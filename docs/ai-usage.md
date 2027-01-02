# AI use in my DiDE project

## Where I needed help

I had already forked DiDE and started it in Docker, but I was unsure what to add. I asked for a project idea and step-by-step help. We settled on a question a reporter could answer when placing a point on the map. How serious does this problem look?

The hardest part for me was getting from a working map to a saved report. I relied on ChatGPT and Codex for explanations, code changes, automated tests, deployment and help drafting the report. I needed that support to finish, and I gained practical experience by following the project from localhost to a public URL.

## What went wrong and what I learned

**I could see the colours, but where was the choice?** The legend showed Low, Medium and High. The selector was inside the report form. To test it, a signed-in reporter had to click inside the campus boundary, choose a level and save. The browser test initially opened the wrong marker. Checking the event ID after reload confirmed that High had been saved.

**Why did my usual login fail?** I expected my original DiDE account to work on localhost. The two sites have separate databases. A local test account let me try the form. Mailpit also made it possible to follow a new account’s verification link without sending email outside the computer.

**Why did a clean installation fail?** My local database already had a column called `dependent_company`. On GitHub the setup tried to add the test user before creating that column. Moving account creation after the database setup fixed the problem. This showed me why testing on a fresh database matters when someone else will run the project.

I now check the server, the signed-in account and the event ID before deciding that a save failed.

## Project questions, rewritten in Turkish

- Çevresel önem düzeyi belirleme sistemi eklemek istiyorum. Yardımcı olur musun?
- GitHub Actions’ta test kullanıcısı oluşturulurken `dependent_company` sütunu bulunamadı hatası alıyorum. Bunu nasıl düzeltebiliriz?
- Bu özelliği test etmek için giriş yapmamız gerekiyor ama localhost’ta kendi hesabımla giriş yapamıyorum. Bunu nasıl çözebiliriz?
- Render’da yayımladıktan sonra kayıt eklemeyi nasıl test edebiliriz?

## Two original messages

“mesela çevresel önem düzeyini nasıl ekleyeceğim”

“siteyi nasıl kontrol edeceğim bi test yapalım seninle”

I described my experience in Turkish. AI helped me draft and translate this reflection. [Original prompts and context](prompts.md)
