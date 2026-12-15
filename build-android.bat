@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo Marriage Connect — Android shell
echo This wraps https://www.marriageconnect.in in its own app.
echo Website updates still deploy to Vercel. Rebuild this APK only
echo when the app name, icon, or this script changes.
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is not on PATH. Install the LTS build from https://nodejs.org and run this again.
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo npm is not on PATH. Reinstall Node.js and run this again.
  exit /b 1
)

echo Installing Capacitor...
call npm install @capacitor/core @capacitor/cli @capacitor/android
if errorlevel 1 (
  echo npm install failed.
  exit /b 1
)

if not exist "android\app\build.gradle" (
  echo Creating the Android project...
  call npx cap add android
  if errorlevel 1 (
    echo Could not create the Android project.
    exit /b 1
  )
) else (
  echo Android project already exists. Syncing...
  call npx cap sync android
  if errorlevel 1 (
    echo cap sync failed.
    exit /b 1
  )
)

echo Applying the Marriage Connect app shell...
if exist "native\MainActivity.java" (
  copy /Y "native\MainActivity.java" "android\app\src\main\java\in\marriageconnect\app\MainActivity.java" >nul
)
if exist "native\AndroidManifest.xml" (
  copy /Y "native\AndroidManifest.xml" "android\app\src\main\AndroidManifest.xml" >nul
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0native\patch-android-manifest.ps1"
  if errorlevel 1 (
    echo Could not add microphone permission to AndroidManifest.xml
    exit /b 1
  )
)

if exist "native\res" (
  echo Applying the Marriage Connect icon and launch screen...
  del /Q "android\app\src\main\res\drawable-v24\ic_launcher_foreground.xml" 2>nul
  del /Q "android\app\src\main\res\mipmap-*\ic_launcher_foreground.png" 2>nul
  powershell -NoProfile -Command "Get-ChildItem 'android\app\src\main\res' -Recurse -Include splash.png,splash.jpg | Remove-Item -Force"
  xcopy /E /Y /I /Q "native\res" "android\app\src\main\res" >nul
)

set "STUDIO="
if exist "%ProgramFiles%\Android\Android Studio\bin\studio64.exe" set "STUDIO=%ProgramFiles%\Android\Android Studio\bin\studio64.exe"
if exist "%ProgramFiles(x86)%\Android\Android Studio\bin\studio64.exe" set "STUDIO=%ProgramFiles(x86)%\Android\Android Studio\bin\studio64.exe"
if exist "%LOCALAPPDATA%\Programs\Android Studio\bin\studio64.exe" set "STUDIO=%LOCALAPPDATA%\Programs\Android Studio\bin\studio64.exe"

echo.
echo Project is ready in the android folder.
echo Package: in.marriageconnect.app
echo Loads:   https://www.marriageconnect.in
echo.
echo In Android Studio: Build - Build Bundle(s) / APK(s) - Build APK(s)
echo Then install that APK on the phone. Google sign-in already uses
echo https://www.marriageconnect.in/auth/callback — leave that redirect as it is.
echo.

if defined STUDIO (
  echo Opening Android Studio...
  start "" "%STUDIO%" "%~dp0android"
) else (
  echo Android Studio was not found.
  echo Install it from https://developer.android.com/studio
  echo Then open the android folder in this project and build the APK.
)

exit /b 0
