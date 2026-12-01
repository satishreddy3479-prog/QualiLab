# -*- mode: python ; coding: utf-8 -*-
import os
import sys
from PyInstaller.utils.hooks import collect_submodules
from PyInstaller.utils.win32.versioninfo import (
    VSVersionInfo,
    FixedFileInfo,
    StringFileInfo,
    StringTable,
    StringStruct,
    VarFileInfo,
    VarStruct,
)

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

_version_info = VSVersionInfo(
    ffi=FixedFileInfo(
        filevers=(0, 1, 0, 0),
        prodvers=(0, 1, 0, 0),
        mask=0x3F,
        flags=0x0,
        OS=0x40004,
        fileType=0x1,
        subtype=0x0,
        date=(0, 0),
    ),
    kids=[
        StringFileInfo(
            [
                StringTable(
                    '040904B0',
                    [
                        StringStruct('CompanyName', 'Six Sigma Analytics'),
                        StringStruct('FileDescription', 'Six Sigma — Quality & Statistical Analytics Suite'),
                        StringStruct('FileVersion', '0.1.0.0'),
                        StringStruct('InternalName', 'SixSigmaDesktop'),
                        StringStruct('LegalCopyright', 'Six Sigma Analytics'),
                        StringStruct('OriginalFilename', 'SixSigmaDesktop.exe'),
                        StringStruct('ProductName', 'Six Sigma Desktop'),
                        StringStruct('ProductVersion', '0.1.0'),
                    ],
                )
            ]
        ),
        VarFileInfo([VarStruct('Translation', [1033, 1200])]),
    ],
)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='SixSigmaDesktop',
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
    icon='assets/sixsigma.ico',
    version=_version_info,
)
