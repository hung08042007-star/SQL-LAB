-- Custom Practice Fixture: QLBH Edge-Case Dataset (v1)
-- HIDDEN dataset: contains walk-in customer HOADON.MAKH = NULL in 2006, DMY trap (10/02/2006),
-- exact boundary (31/12/2006, TRIGIA = 500000), same-date tie-break (15/11/2006), and 2 tied max-revenue months in 2006.
-- All HOADON.NGHD values have midnight (00:00:00) time invariant.

SET DATEFORMAT DMY;

INSERT INTO dbo.KHACHHANG (MAKH, HOTEN, DCHI, SODT, NGSINH, NGDK, DOANHSO) VALUES
('KH01', N'Nguyen Van An',   N'TP.HCM',   '0901000001', '12/04/1985', '10/01/2006', 3900000),
('KH02', N'Tran Thi Binh',   N'Ha Noi',   '0901000002', '20/08/1988', '15/02/2006', 3700000),
('KH03', N'Le Minh Cuong',   N'Da Nang',  '0901000003', '03/11/1990', '01/03/2006', 1800000),
('KH04', N'Pham Thi Dung',   N'Can Tho',  '0901000004', '14/06/1992', '05/01/2005', 6400000),
('KH05', N'Hoang Van Em',    N'Hue',      '0901000005', '25/09/1995', '20/04/2006', 0),
('KH06', N'Bui Quoc Phong',  N'Vung Tau', '0901000006', '18/07/1993', '10/01/2007', 700000);

INSERT INTO dbo.NHANVIEN (MANV, HOTEN, SODT, NGVL) VALUES
('NV01', N'Vo Thanh Nam', '0912000001', '01/01/2005'),
('NV02', N'Do Thi Oanh',  '0912000002', '15/06/2005');

INSERT INTO dbo.SANPHAM (MASP, TENSP, DVT, NUOCSX, GIA) VALUES
('SP01', N'But bi xanh',     N'Cay',   N'Viet Nam',   5000),
('SP02', N'Tap 100 trang',   N'Quyen', N'Viet Nam',   12000),
('SP03', N'May tinh bo tui', N'Cai',   N'Nhat Ban',   250000),
('SP04', N'Balo hoc sinh',   N'Cai',   N'Trung Quoc', 350000);

INSERT INTO dbo.HOADON (SOHD, NGHD, MAKH, MANV, TRIGIA) VALUES
(2001, '10/02/2006', 'KH01', 'NV01', 900000),
(2002, '10/10/2006', 'KH01', 'NV01', 3000000),
(2003, '25/10/2006', NULL,   'NV02', 2000000),
(2004, '15/11/2006', 'KH02', 'NV01', 3200000),
(2005, '15/11/2006', 'KH03', 'NV02', 1800000),
(2006, '31/12/2006', 'KH02', 'NV01', 500000),
(2007, '20/12/2005', 'KH04', 'NV01', 400000),
(2008, '15/01/2007', 'KH04', 'NV02', 6000000),
(2009, '10/03/2007', 'KH06', 'NV01', 300000),
(2010, '22/04/2007', 'KH06', 'NV02', 400000);

INSERT INTO dbo.CTHD (SOHD, MASP, SL) VALUES
(2001, 'SP03', 3),
(2001, 'SP01', 30),
(2002, 'SP03', 12),
(2003, 'SP03', 8),
(2004, 'SP03', 12),
(2004, 'SP01', 40),
(2005, 'SP03', 7),
(2005, 'SP01', 10),
(2006, 'SP03', 2),
(2007, 'SP01', 80),
(2008, 'SP03', 24),
(2009, 'SP01', 60),
(2010, 'SP01', 80);
