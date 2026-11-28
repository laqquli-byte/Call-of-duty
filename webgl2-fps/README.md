# COD Web FPS — WebGL2 Mobil FPS (v4)

Tarayıcıda çalışan, **sıfır bağımlılıklı** (vanilla WebGL2, GLSL ES 3.0) mobil uyumlu FPS oyunu. React/Three.js olan `src/` klasörüne dokunmaz, tamamen bağımsızdır.

## Çalıştırma

`index.html` dosyasını doğrudan açmanız yeterli (file:// desteklenir) veya:

```bash
cd webgl2-fps
python3 -m http.server 8080
# http://localhost:8080
```

## Ekran Görüntüleri

| | |
|---|---|
| ![Sahne](screenshots/action1.png) | ![Bomba](screenshots/nade.png) |
| ![Mobil](screenshots/mobile-game.png) | ![Duraklat](screenshots/pause.png) |

## Kontroller

| Eylem | Mobil | Klavye/Fare |
|---|---|---|
| Hareket | Joystick (sonuna kadar = koşu) | WASD + Shift |
| Bakış | Ekranı sürükle | Fare (pointer lock) / Ok tuşları |
| Ateş | ATEŞ (basılı tut) | Sol tık / Space |
| Dürbün | NİŞAN | Sağ tık |
| Silah değiştir | Alttaki 3 buton | 1 / 2 / 3 / tekerlek |
| El bombası | 💣 butonu | G |
| Şarjör | ŞARJÖR | R |
| Duraklat | ⏸ butonu | Esc |
| Ses | 🔊 butonu | — |

## Özellikler

### Silahlar
- **1 · TÜFEK** — dengeli otomatik, 30/90, kafa 90 / vücut 34
- **2 · POMPALI** — 8 saçma, yakın mesafede yıkıcı, 6/30
- **3 · HAFİ** — yüksek atış hızı, geniş şarjör, 40/160
- Her silahın kendi modeli, geri tepmesi, yayılması ve sesi

### Görsel motor
- FBO post-processing zinciri: film greni, vinyet, kromatik sapma, tonemap, hasar kırmızısı kenar efekti
- Gün batımı gökyüzü kubbesi + güneş + yıldızlar (shader tabanlı)
- Blob gölgeler, prosedürel doku gürültüsü, sis
- Parçalı el silahı modelleri + recoil animasyonu

### Oynanış
- 3 düşman tipi + **BOSS** (her 5. dalga, özel sağlık barı, omuz zırhlı büyük model)
- Düşman yapay zekası: strafe, burst ateş, namlu alevi telegrafı, rusher zigzag
- Ölüm animasyonu, billboard sağlık barları
- Hitscan: kafa/vücut hasarı, geri tepme deseni, ADS (FOV 75→52), koşu (FOV 82)
- **El bombası**: yay fizik, sekme, 7 birim patlama alanı, genişleyen halka efekti
- Mobil nişan yardımı, kombo x2–x5, çoklu ölüm duyuruları (ÇİFT/ÜÇLÜ/ACIMASIZ)
- Toplanabilirler (+40 CAN / +45 CEPHANE), her dalga sonunda +1 bomba
- Hasar yönü göstergesi + ekran sarsıntısı + nabız efekti
- **Minimap**: düşman radarı, sandıklar, toplanabilirler
- **Duraklatma menüsü** + hassasiyet ayarı (kaydedilir)
- Ölüm ekranı istatistikleri + **kalıcı yüksek skor** (localStorage)

### Ses
- WebAudio ile prosedürel sfx — silah başına farklı ateş sesi, patlama, reload
- Prosedürel drone müzik + ritim sequencer

## Dosyalar
- `index.html` — sayfa, HUD, dokunmatik kontroller
- `game.js` — tüm oyun motoru (WebGL2 + oynanış + ses)
- `screenshots/` — ekran görüntüleri
