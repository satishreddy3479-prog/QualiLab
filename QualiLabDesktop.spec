# -*- mode: python ; coding: utf-8 -*-
import os
import sys
from PyInstaller.utils.hooks import collect_submodules

_ROOT = os.path.abspath(SPECPATH)
if _ROOT not in sys.path:
    sys.path.insert(0, _ROOT)

hidden_imports = [
    'backend.api',
    'backend.export',
    'backend.graph_suite',
    'backend.importer',
    'fpdf',
    'openpyxl',
    'docx',
    'PIL.Image',
    'scipy.odr',
    'scipy.interpolate',
    'scipy.optimize',
    'scipy.cluster.hierarchy',
    'scipy.cluster.vq',
    'scipy.spatial.distance',
    'sklearn.cross_decomposition',
    'sklearn.discriminant_analysis',
    'sklearn.model_selection',
    'statsmodels.formula.api',
    'statsmodels.discrete.discrete_model',
    'statsmodels.miscmodels.ordinal_model',
    'statsmodels.multivariate.manova',
    'statsmodels.duration.hazard_regression',
    'statsmodels.stats.anova',
    'statsmodels.stats.outliers_influence',
    'statsmodels.stats.diagnostic',
    'statsmodels.tsa.holtwinters',
    'statsmodels.tsa.seasonal',
    'statsmodels.tsa.statespace.sarimax',
    'statsmodels.tsa.stattools',
]
hidden_imports += collect_submodules('backend')
hidden_imports += collect_submodules('stat_engine')
hidden_imports = list(dict.fromkeys(hidden_imports))

a = Analysis(
    ['desktop_app.py'],
    pathex=[_ROOT],
    binaries=[],
    datas=[
        ('frontend/dist', 'frontend/dist'),
        ('assets', 'assets'),
        ('stat_engine', 'stat_engine'),
        ('backend/validation_manifest.json', 'backend'),
    ],
    hiddenimports=hidden_imports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        'pytest',
        '_pytest',
        'IPython',
        'jupyter',
        'notebook',
        'matplotlib',
        'PIL.ImageTk',
        'setuptools',
        'pip',
        'wheel',
        'tkinter',
    ],
    noarchive=False,
    optimize=1,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='QualiLabDesktop',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=False,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon='assets/qualilab.ico',
)
