from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

project = Path(__file__).resolve().parents[1]
files = [project/'browser'/name for name in ('manifest.json', 'bridge.js', 'background.mjs')]
files.extend([project/'server'/'retailer.mjs',project/'dist'/'browser-actions.mjs',project/'dist'/'cart-review.mjs'])
target = project/'dist'/'assets'/'basketpilot-browser.zip'
with ZipFile(target, 'w', compression=ZIP_DEFLATED) as bundle:
    for source in files:
        entry = ZipInfo(source.name, (2026, 1, 1, 0, 0, 0))
        entry.compress_type = ZIP_DEFLATED
        bundle.writestr(entry, source.read_bytes())
