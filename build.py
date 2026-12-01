#!/usr/bin/env python3
"""Genera dist/scatole-plotter.html: l'app in un unico file, apribile con doppio clic."""
import os, re
os.makedirs('dist', exist_ok=True)
h = open('index.html', encoding='utf-8').read()
css = open('style.css', encoding='utf-8').read()
h = re.sub(r'<link rel="stylesheet" href="style\.css[^"]*">', lambda _: '<style>\n' + css + '\n</style>', h)
for f in ['geometry', 'nesting', 'export', 'app']:
    js = open(f'js/{f}.js', encoding='utf-8').read().replace('</script>', '<\\/script>')
    h = re.sub(rf'<script src="js/{f}\.js[^"]*"></script>', lambda _: '<script>\n' + js + '\n</script>', h)
open('dist/scatole-plotter.html', 'w', encoding='utf-8').write(h)
