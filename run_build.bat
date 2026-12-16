@echo off
cd "c:\Users\ZEESHAN MUSHTAQ\Documents\promptbill-rebuild\promptbill-online"
rmdir /s /q .next
npm run build
echo BUILD_EXIT_CODE=%errorlevel%