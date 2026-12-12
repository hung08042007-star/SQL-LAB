-- Custom Practice Fixture: QLBH Standard Dataset (v1)
-- Public dataset: NO NULL values in HOADON.MAKH, distinct Oct-Dec 2006 dates (>500000), unique max revenue month in 2006.
-- All HOADON.NGHD values have midnight (00:00:00) time invariant.

SET DATEFORMAT DMY;

INSERT INTO dbo.KHACHHANG (MAKH, HOTEN, DCHI, SODT, NGSINH, NGDK, DOANHSO) VALUES
('KH01', N'Nguyen Van An',  N'TP.HCM',  '0901000001', '12/04/1985', '10/01/2006', 2100000),
('KH02', N'Tran Thi Binh',  N'Ha Noi',  '0901000002', '20/08/1988', '15/02/2006', 2000000),
('KH03', N'Le Minh Cuong',  N'Da Nang', '0901000003', '03/11/1990', '01/03/2006', 1700000),
('KH04', N'Pham Thi Dung',  N'Can Tho', '0901000004', '14/06/1992', '05/01/2007', 1100000),
('KH05', N'Hoang Van Em',   N'Hue',     '0901000005', '25/09/1995', '20/04/2006', 0);

INSERT INTO dbo.NHANVIEN (MANV, HOTEN, SODT, NGVL) VALUES
('NV01', N'Vo Thanh Nam', '0912000001', '01/01/2005'),
('NV02', N'Do Thi Oanh',  '0912000002', '15/06/2005');

INSERT INTO dbo.SANPHAM (MASP, TENSP, DVT, NUOCSX, GIA) VALUES
('SP01', N'But bi xanh',     N'Cay',   N'Viet Nam',   5000),
('SP02', N'Tap 100 trang',   N'Quyen', N'Viet Nam',   12000),
('SP03', N'May tinh bo tui', N'Cai',   N'Nhat Ban',   250000),
('SP04', N'Balo hoc sinh',   N'Cai',   N'Trung Quoc', 350000);

INSERT INTO dbo.HOADON (SOHD, NGHD, MAKH, MANV, TRIGIA) VALUES
(1001, '15/08/2006', 'KH01', 'NV01', 600000),
(1002, '10/10/2006', 'KH01', 'NV01', 1500000),
(1003, '20/10/2006', 'KH02', 'NV02', 2000000),
(1004, '12/11/2006', 'KH03', 'NV01', 800000),
(1005, '05/01/2007', 'KH03', 'NV02', 900000),
(1006, '10/02/2007', 'KH04', 'NV01', 550000),
(1007, '20/03/2007', 'KH04', 'NV02', 550000);

INSERT INTO dbo.CTHD (SOHD, MASP, SL) VALUES
(1001, 'SP03', 1),
(1001, 'SP04', 1),
(1002, 'SP03', 6),
(1003, 'SP03', 8),
(1004, 'SP03', 1),
(1004, 'SP01', 110),
(1005, 'SP04', 2),
(1005, 'SP01', 40),
(1006, 'SP03', 2),
(1006, 'SP01', 10),
(1007, 'SP03', 2),
(1007, 'SP01', 10);
