import json, glob
schema = json.load(open('schema.json'))
parts = ['var SCHEMA = ' + json.dumps(schema, indent=1) + ';\n']
for f in sorted(glob.glob('src/*.js')):
    parts.append(open(f).read())
src = open('src/10_core.js').read()
header_end = src.index('*/') + 2
code = src[:header_end] + '\n\n' + parts[0] + '\n' + src[header_end:] + '\n' + '\n'.join(parts[2:])
open('Code.gs', 'w').write(code)
print(len(code), 'chars')
