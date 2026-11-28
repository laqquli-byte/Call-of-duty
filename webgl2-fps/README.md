# WEBGL OPS — Mobil FPS (WebGL2)

Call of Duty tarzı, tarayıcıda çalışan basit bir dalga-tabanlı FPS. Saf WebGL2 (GLSL ES 3.0) ile yazıldı, harici bağımlılık yok. Tek dosyalık oyun kodu: `game.js` + `index.html`.

## Çalıştırma

Dosyayı doğrudan açabilirsin (`index.html` çift tık) veya bir yerel sunucu ile:

```bash
cd webgl2-fps
python3 -m http.server 8000
# sonra http://localhost:8000 adresini aç
```

Telefonda denemek için bilgisayarında sunucuyu başlatıp aynı ağdaki telefondan `http://<bilgisayar-ip>:8000` adresine gir.

## Kontroller

| Eylem | Mobil | Masaüstü |
|---|---|---|
| Hareket | Sol yarıda parmağını kaydır (dinamik joystick) | W A S D |
| Bakış | Sağ yarıda sürükle | Fare (tıkla → pointer lock) veya ← → ↑ ↓ |
| Ateş | ATEŞ düğmesine basılı tut | Sol tık veya Space (basılı tut = otomatik) |
| Şarjör | ŞARJÖR düğmesi | R |

## Oyun

- Dalga sistemi: her dalgada daha çok ve daha güçlü düşman gelir; dalga temizleme bonusu verir.
- Vücut isabeti 34, kafa vuruşu 90 hasar; hitmarker (kafada kırmızı).
- 4 saniye hasar almazsan can yenilenir (COD tarzı).
- Hitscan atış, tracer efektleri, namlu alevi, geri tepme, WebAudio ile prosedürel silah sesleri.
- Mobil için: tam ekran, `devicePixelRatio` ölçekleme (en fazla 2x), `touch-action: none` ile kaydırma/zoom engellenir, safe-area destekli HUD.

## Dosyalar

- `index.html` — HUD, dokunmatik kontrollerin yerleşimi ve stiller.
- `game.js` — WebGL2 render (MAT4 matematiği, shader'lar, mesh'ler), oyun döngüsü, düşman AI, çarpışma, ses sentezi.

## Ekran Görüntüleri

| | |
|---|---|
| ![Masaüstü oyun içi](screenshots/action2.png) | ![Masaüstü çatışma](screenshots/action3.png) |
| ![Mobil oyun içi](screenshots/mobile-game.png) | ![Mobil menü](screenshots/mobile-menu.png) |
