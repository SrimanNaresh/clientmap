"""SQL Server access (pymssql) with a tiny connection pool and idempotent schema setup."""
import os
import queue
import threading
import time
from contextlib import contextmanager

import pymssql

_POOL: "queue.LifoQueue[pymssql.Connection]" = queue.LifoQueue(maxsize=10)
_LOCK = threading.Lock()


def _connect():
    return pymssql.connect(
        server=os.environ["DB_SERVER"],
        port=os.environ.get("DB_PORT", "1433"),
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        database=os.environ.get("DB_NAME", "T_Map"),
        login_timeout=15,
        timeout=60,
        charset="UTF-8",
        autocommit=False,
    )


@contextmanager
def conn():
    """Yield a pooled connection; commits on success, rolls back on error."""
    try:
        c, last = _POOL.get_nowait()
    except queue.Empty:
        c, last = _connect(), time.time()
    ok = False
    try:
        # liveness check only for connections idle for a while (saves a round trip)
        if time.time() - last > 120:
            try:
                cur = c.cursor()
                cur.execute("SELECT 1")
                cur.fetchall()
            except Exception:
                try:
                    c.close()
                except Exception:
                    pass
                c = _connect()
        yield c
        c.commit()
        ok = True
    finally:
        if ok:
            try:
                _POOL.put_nowait((c, time.time()))
            except queue.Full:
                c.close()
        else:
            try:
                c.rollback()
                _POOL.put_nowait((c, time.time()))
            except Exception:
                try:
                    c.close()
                except Exception:
                    pass


def query(sql, params=None, one=False):
    with conn() as c:
        cur = c.cursor(as_dict=True)
        cur.execute(sql, params or ())
        rows = cur.fetchall()
        return (rows[0] if rows else None) if one else rows


def execute(sql, params=None):
    """Execute and return the first row of any OUTPUT/SELECT result (or None)."""
    with conn() as c:
        cur = c.cursor(as_dict=True)
        cur.execute(sql, params or ())
        try:
            return cur.fetchone()
        except pymssql.OperationalError:
            return None


SCHEMA = [
    """IF OBJECT_ID('dbo.Users') IS NULL CREATE TABLE dbo.Users(
        Id INT IDENTITY PRIMARY KEY,
        Username NVARCHAR(100) NOT NULL UNIQUE,
        PasswordHash NVARCHAR(200) NOT NULL,
        FullName NVARCHAR(200) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF OBJECT_ID('dbo.Projects') IS NULL CREATE TABLE dbo.Projects(
        Id INT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        Name NVARCHAR(200) NOT NULL,
        WebsiteUrl NVARCHAR(500) NULL,
        AttachmentName NVARCHAR(300) NULL,
        AttachmentPath NVARCHAR(500) NULL,
        AttachmentMime NVARCHAR(150) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF OBJECT_ID('dbo.Customers') IS NULL CREATE TABLE dbo.Customers(
        Id INT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        Name NVARCHAR(200) NOT NULL,
        Mobile NVARCHAR(30) NOT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF OBJECT_ID('dbo.ShareLinks') IS NULL CREATE TABLE dbo.ShareLinks(
        Token NVARCHAR(64) NOT NULL PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        ProjectId INT NOT NULL REFERENCES dbo.Projects(Id) ON DELETE CASCADE,
        CustomerId INT NULL,
        ExpiresAt DATETIME2 NOT NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF OBJECT_ID('dbo.Visits') IS NULL CREATE TABLE dbo.Visits(
        Id INT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        ClinicName NVARCHAR(200) NOT NULL,
        DoctorName NVARCHAR(200) NULL,
        VisitDate DATE NOT NULL,
        FollowUpDate DATE NULL,
        ReferralDoctor NVARCHAR(200) NULL,
        PersonMet NVARCHAR(200) NULL,
        Notes NVARCHAR(MAX) NULL,
        Status NVARCHAR(40) NOT NULL DEFAULT 'Visited',
        Latitude FLOAT NULL,
        Longitude FLOAT NULL,
        LocationText NVARCHAR(500) NULL,
        IsDeleted BIT NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF OBJECT_ID('dbo.VisitImages') IS NULL CREATE TABLE dbo.VisitImages(
        Id INT IDENTITY PRIMARY KEY,
        VisitId INT NOT NULL REFERENCES dbo.Visits(Id),
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        FileName NVARCHAR(300) NOT NULL,
        FilePath NVARCHAR(500) NOT NULL,
        Mime NVARCHAR(150) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF OBJECT_ID('dbo.Clinics') IS NULL CREATE TABLE dbo.Clinics(
        Id INT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        Name NVARCHAR(200) NOT NULL,
        Address NVARCHAR(600) NULL,
        Mobile NVARCHAR(60) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF OBJECT_ID('dbo.Packages') IS NULL CREATE TABLE dbo.Packages(
        Id INT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        Name NVARCHAR(200) NOT NULL,
        SortOrder INT NOT NULL DEFAULT 0,
        IsDeleted BIT NOT NULL DEFAULT 0)""",
    """IF OBJECT_ID('dbo.Invoices') IS NULL CREATE TABLE dbo.Invoices(
        Id INT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        ClinicId INT NULL,
        ClinicName NVARCHAR(200) NOT NULL,
        ClinicAddress NVARCHAR(600) NULL,
        ClinicMobile NVARCHAR(60) NULL,
        BillDate DATE NOT NULL,
        TotalAmount DECIMAL(14,2) NOT NULL DEFAULT 0,
        TotalDiscount DECIMAL(14,2) NOT NULL DEFAULT 0,
        TotalTax DECIMAL(14,2) NOT NULL DEFAULT 0,
        TotalFinal DECIMAL(14,2) NOT NULL DEFAULT 0,
        TotalAmc DECIMAL(14,2) NOT NULL DEFAULT 0,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF OBJECT_ID('dbo.InvoiceItems') IS NULL CREATE TABLE dbo.InvoiceItems(
        Id INT IDENTITY PRIMARY KEY,
        InvoiceId INT NOT NULL REFERENCES dbo.Invoices(Id) ON DELETE CASCADE,
        PackageName NVARCHAR(200) NOT NULL,
        BillingType NVARCHAR(30) NOT NULL,
        Amount DECIMAL(14,2) NOT NULL DEFAULT 0,
        Discount DECIMAL(14,2) NOT NULL DEFAULT 0,
        TaxPercent DECIMAL(6,2) NOT NULL DEFAULT 0,
        TaxAmount DECIMAL(14,2) NOT NULL DEFAULT 0,
        FinalAmount DECIMAL(14,2) NOT NULL DEFAULT 0,
        AmcAmount DECIMAL(14,2) NOT NULL DEFAULT 0,
        SortOrder INT NOT NULL DEFAULT 0)""",
    "IF COL_LENGTH('dbo.Customers','Url') IS NULL ALTER TABLE dbo.Customers ADD Url NVARCHAR(500) NULL",
    "IF COL_LENGTH('dbo.Customers','ContactPerson') IS NULL ALTER TABLE dbo.Customers ADD ContactPerson NVARCHAR(200) NULL",
    "IF COL_LENGTH('dbo.Customers','StartDate') IS NULL ALTER TABLE dbo.Customers ADD StartDate DATE NULL",
    "IF COL_LENGTH('dbo.Customers','EndDate') IS NULL ALTER TABLE dbo.Customers ADD EndDate DATE NULL",
    "IF COL_LENGTH('dbo.Customers','Duration') IS NULL ALTER TABLE dbo.Customers ADD Duration NVARCHAR(100) NULL",
    "IF COL_LENGTH('dbo.Customers','Address') IS NULL ALTER TABLE dbo.Customers ADD Address NVARCHAR(600) NULL",
    # package master: defaults copied into new invoice rows
    "IF COL_LENGTH('dbo.Packages','Description') IS NULL ALTER TABLE dbo.Packages ADD Description NVARCHAR(500) NULL",
    "IF COL_LENGTH('dbo.Packages','BillingType') IS NULL ALTER TABLE dbo.Packages ADD BillingType NVARCHAR(30) NOT NULL DEFAULT 'One time'",
    "IF COL_LENGTH('dbo.Packages','Amount') IS NULL ALTER TABLE dbo.Packages ADD Amount DECIMAL(14,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('dbo.Packages','TaxPercent') IS NULL ALTER TABLE dbo.Packages ADD TaxPercent DECIMAL(6,2) NOT NULL DEFAULT 18",
    "IF COL_LENGTH('dbo.Packages','AmcAmount') IS NULL ALTER TABLE dbo.Packages ADD AmcAmount DECIMAL(14,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('dbo.Packages','IsActive') IS NULL ALTER TABLE dbo.Packages ADD IsActive BIT NOT NULL DEFAULT 1",
    # two editions per package: Web (cost + cloud per year) and Windows exe (cost + installation + AMC per year)
    "IF COL_LENGTH('dbo.Packages','WebCost') IS NULL ALTER TABLE dbo.Packages ADD WebCost DECIMAL(14,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('dbo.Packages','WebCloud') IS NULL ALTER TABLE dbo.Packages ADD WebCloud DECIMAL(14,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('dbo.Packages','WinCost') IS NULL ALTER TABLE dbo.Packages ADD WinCost DECIMAL(14,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('dbo.Packages','WinInstall') IS NULL ALTER TABLE dbo.Packages ADD WinInstall DECIMAL(14,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('dbo.Packages','WinAmc') IS NULL ALTER TABLE dbo.Packages ADD WinAmc DECIMAL(14,2) NOT NULL DEFAULT 0",
    "IF COL_LENGTH('dbo.InvoiceItems','Edition') IS NULL ALTER TABLE dbo.InvoiceItems ADD Edition NVARCHAR(20) NULL",
    # how a line's amount splits: Web = product + cloud, Windows = product + installation + AMC
    "IF COL_LENGTH('dbo.InvoiceItems','ProductAmount') IS NULL ALTER TABLE dbo.InvoiceItems ADD ProductAmount DECIMAL(14,2) NULL",
    "IF COL_LENGTH('dbo.InvoiceItems','CloudAmount') IS NULL ALTER TABLE dbo.InvoiceItems ADD CloudAmount DECIMAL(14,2) NULL",
    "IF COL_LENGTH('dbo.InvoiceItems','InstallAmount') IS NULL ALTER TABLE dbo.InvoiceItems ADD InstallAmount DECIMAL(14,2) NULL",
    "IF COL_LENGTH('dbo.InvoiceItems','AmcChargeAmount') IS NULL ALTER TABLE dbo.InvoiceItems ADD AmcChargeAmount DECIMAL(14,2) NULL",
    # invoice-level details: service period, Web / Windows, billing, one discount for the whole bill
    "IF COL_LENGTH('dbo.Invoices','StartDate') IS NULL ALTER TABLE dbo.Invoices ADD StartDate DATE NULL",
    "IF COL_LENGTH('dbo.Invoices','EndDate') IS NULL ALTER TABLE dbo.Invoices ADD EndDate DATE NULL",
    "IF COL_LENGTH('dbo.Invoices','Edition') IS NULL ALTER TABLE dbo.Invoices ADD Edition NVARCHAR(20) NULL",
    "IF COL_LENGTH('dbo.Invoices','BillingType') IS NULL ALTER TABLE dbo.Invoices ADD BillingType NVARCHAR(30) NULL",
    "IF COL_LENGTH('dbo.Invoices','DiscountType') IS NULL ALTER TABLE dbo.Invoices ADD DiscountType NVARCHAR(10) NULL",
    "IF COL_LENGTH('dbo.Invoices','DiscountValue') IS NULL ALTER TABLE dbo.Invoices ADD DiscountValue DECIMAL(14,2) NULL",
    # payment taken against the invoice: Cash / UPI, how much, UPI reference
    "IF COL_LENGTH('dbo.Invoices','PaymentMode') IS NULL ALTER TABLE dbo.Invoices ADD PaymentMode NVARCHAR(10) NULL",
    "IF COL_LENGTH('dbo.Invoices','PaidAmount') IS NULL ALTER TABLE dbo.Invoices ADD PaidAmount DECIMAL(14,2) NULL",
    "IF COL_LENGTH('dbo.Invoices','PaymentRef') IS NULL ALTER TABLE dbo.Invoices ADD PaymentRef NVARCHAR(100) NULL",
    """IF OBJECT_ID('dbo.Durations') IS NULL CREATE TABLE dbo.Durations(
        Id INT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        Name NVARCHAR(100) NOT NULL,
        Months INT NULL,
        SortOrder INT NOT NULL DEFAULT 0,
        IsDeleted BIT NOT NULL DEFAULT 0)""",
    # small per-user editable lists (Near Me categories and distances)
    """IF OBJECT_ID('dbo.Lookups') IS NULL CREATE TABLE dbo.Lookups(
        Id INT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        Kind NVARCHAR(30) NOT NULL,
        Name NVARCHAR(100) NOT NULL,
        Value NVARCHAR(300) NULL,
        SortOrder INT NOT NULL DEFAULT 0,
        IsDeleted BIT NOT NULL DEFAULT 0)""",
    # places picked from Near Me to visit later
    """IF OBJECT_ID('dbo.PlanVisits') IS NULL CREATE TABLE dbo.PlanVisits(
        Id INT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        PlaceId NVARCHAR(300) NULL,
        Name NVARCHAR(300) NOT NULL,
        Category NVARCHAR(100) NULL,
        Address NVARCHAR(600) NULL,
        Phone NVARCHAR(60) NULL,
        Latitude FLOAT NULL,
        Longitude FLOAT NULL,
        MapsUrl NVARCHAR(1000) NULL,
        Rating FLOAT NULL,
        RatingCount INT NULL,
        PlanDate DATE NULL,
        Status NVARCHAR(20) NOT NULL DEFAULT 'Planned',
        VisitId INT NULL,
        Notes NVARCHAR(1000) NULL,
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        UpdatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_PlanVisits_User')
        CREATE INDEX IX_PlanVisits_User ON dbo.PlanVisits(UserId, Status)""",
    """IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_Visits_User')
        CREATE INDEX IX_Visits_User ON dbo.Visits(UserId, IsDeleted, VisitDate)""",
    # every payment received for an invoice; Source 'Invoice' = the one taken in the invoice wizard
    """IF OBJECT_ID('dbo.InvoicePayments') IS NULL CREATE TABLE dbo.InvoicePayments(
        Id INT IDENTITY PRIMARY KEY,
        InvoiceId INT NOT NULL REFERENCES dbo.Invoices(Id) ON DELETE CASCADE,
        PayDate DATE NOT NULL,
        Mode NVARCHAR(10) NOT NULL,
        Amount DECIMAL(14,2) NOT NULL,
        Ref NVARCHAR(100) NULL,
        Note NVARCHAR(300) NULL,
        Source NVARCHAR(10) NOT NULL DEFAULT 'Payment',
        CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())""",
    """IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name='IX_InvoicePayments_Invoice')
        CREATE INDEX IX_InvoicePayments_Invoice ON dbo.InvoicePayments(InvoiceId)""",
    # invoices paid before the payments table existed: carry their paid amount over once
    """INSERT INTO dbo.InvoicePayments(InvoiceId,PayDate,Mode,Amount,Ref,Source)
        SELECT v.Id, v.BillDate, ISNULL(v.PaymentMode,'Cash'), v.PaidAmount, v.PaymentRef, 'Invoice' FROM dbo.Invoices v
        WHERE v.PaidAmount > 0 AND NOT EXISTS (SELECT 1 FROM dbo.InvoicePayments p WHERE p.InvoiceId = v.Id)""",
]


def init_schema():
    with conn() as c:
        cur = c.cursor()
        for stmt in SCHEMA:
            cur.execute(stmt)
