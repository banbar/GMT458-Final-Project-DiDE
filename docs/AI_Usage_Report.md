# AI Usage & Learning Reflection Report (GMT 458 – Final Assignment)

**Student ID:** `2220674014`  
**Project:** EcoDiDeloji (Branch: `2220674014-dide-greenscale`)  
**AI Assistant Used:** Antigravity (Gemini)

---

## 1. How I Utilized AI
At the start of the assignment, I asked the AI to build a complete first draft end-to-end and present it to me so I could inspect what was changed and how a Web-GIS project is extended. When I reviewed that first version, I realized it contained too many unfamiliar technical layers that I did not genuinely understand. I stopped, asked for clear explanations of the concepts, and chose to **restart from scratch together**—this time taking the lead on product design, gamification, visual identity, and spatial features while directing the AI step by step. I also used AI to search and summarize Scopus-indexed literature, write Docker/JMeter/CI-CD boilerplate, and test ideas iteratively.

## 2. What I Learned
Through this two-pass process, I gained a conceptual and practical understanding (at an architectural level rather than deep mastery) of **GitHub Fork & branching (`origin` vs. `upstream`)**, **Docker containerization**, **cloud deployment with HTTPS/SSL on Render**, **Apache JMeter load testing**, **PostGIS `GiST` spatial indexing**, and **GitHub Actions CI/CD**. I also learned how open geospatial data (OpenStreetMap) can be used to generate **LOD1-level 3D building visualizations**, and just as importantly, when to cut an unstable feature due to time and reliability constraints.

## 3. Errors Encountered & How We Fixed Them
1. **Over-engineered First Draft:** The initial AI-only version added complexity I could not fully own. *Fix:* Reset to a clean branch from `main` and rebuilt **EcoDiDeloji** strictly around my own design decisions.
2. **Experimental 3D Ankara Map Failure:** We attempted a Pokémon GO / Subway Surfers–style 3D street view using MapLibre GL and open data; external tile sources timed out (`tiles.openfreemap.org`), layer names mismatched (`protomaps/buildings`), and the browser view became unstable. *Fix:* Made an engineering trade-off to remove the experimental 3D overlay cleanly and keep the 2D Leaflet experience reliable.
3. **Zoom-Dependent Hexagonal Grid:** The 1×/2×/3× honeycomb grid initially resized when zooming. *Fix:* Locked hexagons to a fixed real-world geographic lattice (~950 m radius).
4. **Live UI, Encoding & Security Fixes:** Fixed missing initial map avatar, rigid polka-dot grid (switched to organic random scatter), Turkish UTF-8 SQL piping (`PGCLIENTENCODING=UTF8`), EN/TR language-switcher sync (`languagechange` event), fresh Render DB auto-bootstrap, and **GitGuardian hardcoded-secret alerts** in `render.yaml` (`generateValue: true`) and `docker-compose.app.yml` (`.env.example` + required env vars, then squashed PR history cleanly).

## 4. Representative AI Prompts Used
1. *"Repoyu forklamayı bana da öğreteceksin ama unutma ben hiç yapmadım."*
2. *"Ben bu ödevden hiç bir şey öğrenmedim... Bence ödeve sıfırdan başlayalım, yine sen inşa et ama ben de mühendis kimliğimle süreci görüp sana direktiflerde bulunayım."*
3. *"Ekolojik denge skoru istiyorum ve skorlara bağlı haritada gözükecek avatarlar istiyorum. Her karakter min beş rozet tamamlamadan diğer karakter açılmasın. Kırmızı bölgeler düşük puanlı (1×), açık renkli yerler 3× çarpana sahip olsun."*
4. *"Hep kötü şeyler yüklemek zorunda değiller, iyi şeyler de yükleyebilsinler (kedi evi, kuş yuvası, bakımlı ortak alan, min 500–1000 m temiz yol); 5 tane belirtilmesiyle ek puan kazansınlar."*
5. *"Bal peteği zoom miktarıyla değişkenlik gösteriyor sabit kalmalı. EN butonuyla birlikte bizim kutucuğumuz İngilizce olmuyor."*
6. *"Ankara'nın açık verileriyle sokaklarda 3D gezebileceğimiz bir şey hayal etmiştim... Biz 3D fikrinden vazgeçelim ve buraya kadarı ekleyip teslimi bitirelim."*
