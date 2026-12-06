# نصب روی cPanel

1. MultiPHP Manager: نسخهٔ PHP دامنه را 8.1 یا بالاتر بگذارید (افزونه‌های pdo_mysql و mbstring فعال).
2. MySQL Databases: یک دیتابیس (مثلاً darts) و یک کاربر با رمز قوی بسازید.
   Add User To Database و ALL PRIVILEGES.
3. phpMyAdmin: دیتابیس را انتخاب کنید ← Import ← schema.sql ← Go.
4. File Manager: فایل darts-server.zip را در public_html آپلود و Extract کنید (پوشهٔ public_html/darts).
   در Settings گزینهٔ Show Hidden Files را روشن کنید تا .htaccess دیده شود.
5. در darts/lib فایل config.sample.php را به config.php کپی و ویرایش کنید
   (نام کامل دیتابیس و کاربر همراه پیشوند cPanel، رمز، و setup_key تصادفی با حداقل ۲۰ کاراکتر).
6. SSL/TLS Status ← Run AutoSSL. (.htaccess همه را به https می‌برد.)
7. https://yourdomain.ir/darts/ ← «لیگ و ذخیره‌سازی» ← ساخت مدیر.
8. بعد از ساخت مدیر، setup_key را خالی کنید.
9. آزمایش امنیت: باز کردن /darts/lib/config.php و /darts/schema.sql باید 403 بدهد.

## پشتیبان
phpMyAdmin ← Export، به‌ویژه بعد از هر مرحله.

## انتقال مسابقهٔ ثبت‌شده در نسخهٔ قبلی
در نسخهٔ قبلی «پشتیبان ← کپی»، در سایت «پشتیبان ← بازیابی»، سپس مرحلهٔ خالی را باز کنید و «ذخیرهٔ مسابقهٔ فعلی».

## صفحه‌ها
- /darts/               پنل داور و مدیر
- /darts/standings.php  رده‌بندی عمومی
