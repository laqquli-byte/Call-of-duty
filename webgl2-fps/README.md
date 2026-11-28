# WEBGL OPS — Mobil FPS (WebGL2)

Call of Duty tarzı, tarayıcıda çalışan dalga-tabanlı FPS. Saf WebGL2 (GLSL ES 3.0) ile yazıldı, harici bağımlılık yok. Tek dosyalık oyun kodu: `game.js` + `index.html`.

## Çalıştırma

Dosyayı doğrudan açabilirsin (`index.html` çift tık) veya bir yerel sunucu ile:

```bash
cd webgl2-fps
python3 -m http.server 8000
# sonra http://localhost:8000 adresini aç
```

Telefonda denemek için bilgisayarında sunucuyu başlatıp aynı ağdaki telefondan `http://<bilgisayar-ip>:8000` adresine gir.

## Ekran Görüntüleri

| | |
|---|---|
| ![Masaüstü oyun içi](screenshots/action1.png) | ![Masaüstü çatışma](screenshots/action3.png) |
| ![Mobil oyun içi](screenshots/mobile-game.png) | ![Mobil menü](screenshots/mobile-menu.png) |

## Kontroller

| Eylem | Mobil | Masaüstü |
|---|---|---|
| Hareket | Sol yarıda parmağını kaydır (dinamik joystick) | W A S D |
| Bakış | Sağ yarıda sürükle | Fare (tıkla → pointer lock) veya ← → ↑ ↓ |
| Ateş | ATEŞ düğmesine basılı tut | Sol tık veya Space (basılı tut = otomatik) |
| Şarjör | ŞARJÖR düğmesi | R |

## Oyun

- **Düşman tipleri:** Piyade (kırmızı, taburcu), Baskıncı (turuncu, hızlı + yakın dövüş), Ağır (mor, dayanıklı + güçlü atış). İnsanumsu rig: bacak animasyonu, kalkan vizör, elindeki silah, üstlerinde sağlık barı.
- **Dalga sistemi:** her dalgada karışık ve daha güçlü düşmanlar; dalga temizleme bonusu.
- **Nişan sistemi:** hitscan atış, kafa/vücut hitbox'ı (90/34 hasar), mobilde hafif nişan yardımı (hafif hedef kilitleme), hitmarker ve hasar sayacı pop-up'ları.
- **Kombo:** 3 saniye içinde üst üste öldürürsen skora x2…x5 çarpanı uygulanır.
- **Toplanabilirler:** ölen düşmanlar can paketi (+40) veya cephane paketi (+45 rezerv) bırakır.
- **Rezerv cephane:** şarjör 30, rezerv 90 ile başlarsın; şarjör dolarken rezervden düşer.
- **Geri bildirim:** hasar aldığında yön göstergesi + ekran kenarı kızarması, düşük canda nabız efekti, kamera sarsıntısı, crosshair ateş tepmesi.
- 4 saniye hasar almazsan can yenilenir (COD tarzı).
- Efektler: namlu alevi, tracer'lar, isabet parçacıkları, ölüm patlaması; WebAudio ile prosedürel sesler (silah, kafa vuruşu, ölüm, toplama, yakın dövüş).
- Mobil: tam ekran, DPR ölçekleme, `touch-action: none`, safe-area HUD.

## Dosyalar

- `index.html` — HUD, dokunmatik kontrollerin yerleşimi ve stiller.
- `game.js` — WebGL2 render (MAT4 matematiği, shader'lar, mesh'ler, billboard efektleri), oyun döngüsü, düşman AI/rig, çarpışma, ses sentezi.
- `screenshots/` — headless Chrome + SwiftShader ile çekilmiş görüntüler.
