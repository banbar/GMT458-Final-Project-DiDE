# AI usage reflection — draft for student review

## How AI was used

I used AI assistance to explore an extension to DiDE that records environmental severity as low, medium or high. The assistant helped inspect the existing project, prepare unit tests, update the README and configure an automated test workflow. It also helped prepare and run a local JMeter experiment.

## What I learned

The project includes a browser form, application logic and a spatial database. A visible legend alone does not establish that a selected value is saved. Unit tests check normalization in isolation, while a complete check also requires submitting and reopening an event. Short homepage performance tests have limited scope.

## Errors and corrections

PowerShell initially blocked the npm script. Running npm.cmd test worked and all four unit tests passed. The assistant initially assumed the severity selector was absent. Reading the form and application code showed that a selector and server-side handling already existed. The local JMeter run initially stalled in the restricted environment. It completed when run with the required local permissions.

## Example prompts

- “ben github kısmını fork işini yaptım knedi dalımı doluşturdum docker haline getirdim şu anda dockerda projem aktif zaten sana ekte projeyi zip olarak atacağım bundan sonra ne yapacağımı bilmiyorum beraber adım adım gidelim bana bir fikir bul”
- “kanka webgis final projeme kaldığımız yerden devam edelim”
- “eksik olan ne varsa ödevi analiz et yapmamız gereken her şeyi yap”
- “evet sıradaki aşamayı da yap”

Student note — Review this draft, describe your own learning in your own words, and add any prompts missing from this list before submission.
