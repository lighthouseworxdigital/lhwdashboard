import json, glob, base64
schema = json.load(open('schema.json'))
logo = base64.b64encode(open('assets/logo-invoice.png', 'rb').read()).decode()
consts = 'var SCHEMA = ' + json.dumps(schema, indent=1) + ';\n\n// Lighthouse logo for invoice PDFs (backend/assets/logo-invoice.png)\nvar LOGO_PNG_B64 = \'' + logo + '\';\n'
files = sorted(glob.glob('src/*.js'))
src = open(files[0]).read()
header_end = src.index('*/') + 2
code = src[:header_end] + '\n\n' + consts + '\n' + src[header_end:] + '\n' + '\n'.join(open(f).read() for f in files[1:])
open('Code.gs', 'w').write(code)
print(len(code), 'chars')
