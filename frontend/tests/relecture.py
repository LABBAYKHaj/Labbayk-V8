"""Exécuter depuis frontend, avec le chemin du dépôt backend compilé en argument."""
from pathlib import Path
from subprocess import run
import sys
root=Path(__file__).resolve().parents[1]
def check(*cmd):
    run(cmd,check=True,cwd=root)
check('npm','run','build')
check('npm','test')
check('node','tests/contrat.mjs',*sys.argv[1:])
check('node','tests/wasm-check.cjs')
check('node','inscription/verifier.cjs')
(root/'preuves').mkdir(exist_ok=True)
for name in ['notice','parcours-45','browser','journey','test-vault','rattachement','interface15','rattachement-wasm','rights-browser']:
    check(sys.executable,'tests/'+name+'.py')
check(sys.executable,'tests/rights-browser.py','--reprise')
print('Parcours locaux terminés.')
