#!/usr/bin/env python3
"""Builds dist/index.html (PWA, for hosting) and dist/try-it.html (no service worker, for the Claude page)."""
import os, shutil, json
R = os.path.dirname(os.path.abspath(__file__))
rd = lambda p: open(os.path.join(R, p), encoding='utf-8').read()
tpl = rd('src/template.html')
ui = '\n'.join(rd('src/' + f) for f in ['ui_core.js', 'ui_views.js', 'ui_events.js'])
html = tpl.replace('/*STYLE*/', rd('src/style.css')).replace('/*DATA*/', rd('src/data.js')).replace('/*ENGINE*/', rd('src/engine.js')).replace('/*UI*/', ui)
os.makedirs(os.path.join(R, 'dist'), exist_ok=True)
pwa = html.replace('<!--PWA_HEAD-->', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">').replace('<!--PWA_FLAG-->', '<script>window.__PWA=true</script>')
plain = html.replace('<!--PWA_HEAD-->', '').replace('<!--PWA_FLAG-->', '')
open(os.path.join(R, 'dist/index.html'), 'w', encoding='utf-8').write(pwa)
open(os.path.join(R, 'dist/try-it.html'), 'w', encoding='utf-8').write(plain)
for f in ['manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png']:
    if os.path.exists(os.path.join(R, 'pwa', f)):
        shutil.copy(os.path.join(R, 'pwa', f), os.path.join(R, 'dist', f))
print('built', len(pwa), 'bytes')
