; Electron names the start-up entry after the app's id. An update keeps it.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${APP_ID}"
    ; The last update it downloaded.
    RMDir /r "$LOCALAPPDATA\prepwon-updater"
  ${endIf}
!macroend
