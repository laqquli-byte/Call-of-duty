# COD Web FPS — WebGL2 Mobil FPS (v3)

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
| ![Sahne](screenshots/action1.png) | ![Çatışma](screenshots/action3.png) |
| ![Mobil](screenshots/mobile-game.png) | ![Menü](screenshots/mobile-menu.png) |

## Kontroller

| Eylem | Mobil | Klavye/Fare |
|---|---|---|
| Hareket | Joystick (sonuna kadar = koşu) | WASD + Shift |
| Bakış | Ekranı sürükle | Fare (pointer lock) / Ok tuşları |
| Ateş | ATEŞ (basılı tut) | Sol tık / Space |
| Dürbün | NİŞAN | Sağ tık |
| Şarjör | ŞARJÖR | R |
| Ses | 🔊 butonu | — |

## Özellikler

### Görsel motor
- FBO post-processing zinciri: film greni, vinyet, kromatik sapma, tonemap, hasar kırmızısı kenar efekti
- Gün batımı gökyüzü kubbesi + güneş diski + yıldızlar (shader tabanlı)
- Blob gölgeler, prosedürel doku gürültüsü, sis
- Parçalı el silahı modeli (vizör, gövde, şarjör), recoil animasyonu

### Oynanış
- 3 düşman tipi: Grunt (dengeli), Rusher (hızlı, yakın dövüş), Heavy (tank) — yürüyen insansı rig'ler + billboard sağlık barları
- Ölüm animasyonu (düşme + batma)
- Hitscan atış: kafa 90 / vücut 34 hasar, geri tepme deseni, ADS (FOV 75→52), koşu (FOV 82)
- Mobil nişan yardımı
- Kombo çarpanı x2–x5, hasar sayı pop-up'ları
- Toplanabilirler: +40 CAN, +45 CEPHANE
- Şarjör 30 / rezerv 90, şarjör değiştirme animasyonu
- Hasar yönü göstergesi + ekran sarsıntısı + nabız efekti
- Ölüm ekranında istatistikler: skor, kill, dalga, isabet %, kafa vuruşu %

### Ses
- WebAudio ile prosedürel sfx (ateş, hitmarker, düşman, toplama)
- Prosedürel drone müzik + ritim sequencer

## Dosyalar
- `index.html` — sayfa, HUD, dokunmatik kontroller
- `game.js` — tüm oyun motoru (WebGL2 + oynanış + ses)
- `screenshots/` — ekran görüntüleri
