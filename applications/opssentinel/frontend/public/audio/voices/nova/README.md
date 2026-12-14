# NOVA Voice Assets
Optional prerecorded MP3 lines (`startup.mp3`, `welcome.mp3`, `connected.mp3`, `critical.mp3`, `analyzing.mp3`, `recovery.mp3`, `shutdown.mp3`) can be placed here.
When absent, `src/services/voiceEngine.js` automatically synthesizes speech using the browser Web Speech API tuned for the calm NOVA female profile.
