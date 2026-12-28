# -*- mode: python ; coding: utf-8 -*-
# Build from the project folder with: pyinstaller desktop/wordle.spec

a = Analysis(
    ['wordle.py'],
    datas=[('../web', 'web'), ('icon.ico', 'desktop')],
    excludes=['tkinter', 'numpy', 'PIL', 'pygame'],
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    name='wordle',
    console=False,
    upx=False,
    icon=['icon.ico'],
)
