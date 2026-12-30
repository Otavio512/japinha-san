"""Ajustes no projeto Android gerado: câmera, salvar arquivos e tela sempre ligada no tablet."""
import re, sys, glob
app = sys.argv[1]
m = 'android/app/src/main/AndroidManifest.xml'
s = open(m, encoding='utf-8').read()
perm = '''    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
''' if app == 'funcionario' else ''
if app != 'tablet':
    perm += '''    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />
'''
    s = s.replace('<application', '<application\n        android:requestLegacyExternalStorage="true"', 1)
assert '</manifest>' in s
s = s.replace('</manifest>', perm + '</manifest>')
open(m, 'w', encoding='utf-8').write(s)
if app == 'tablet':
    f = glob.glob('android/app/src/main/java/**/MainActivity.java', recursive=True)[0]
    pkg = re.search(r'package ([\w.]+);', open(f).read()).group(1)
    open(f, 'w').write(f'''package {pkg};

import android.os.Bundle;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {{
    @Override
    public void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }}
}}
''')
print('ajustado:', app)
