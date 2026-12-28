"""Builds the Android app with the plain Android tools, no Gradle needed.

    python android/build.py --jdk <JDK 17+> --tools <build-tools folder> --platform <platforms/android-36>
                            --keystore <your.keystore> --password-file <file>

The keystore is what proves an update comes from you. Keep it safe and out of the repo.
"""

import argparse
import os
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
MIN_SDK = "24"

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
for name in ("jdk", "tools", "platform", "keystore", "password-file"):
    parser.add_argument(f"--{name}", type=Path, required=True)
parser.add_argument("--out", type=Path, default=ROOT / "dist" / "wordle.apk")
args = parser.parse_args()

java = args.jdk / "bin" / "java"
android_jar = args.platform / "android.jar"


def run(*command):
    subprocess.run([str(part) for part in command], check=True, env={**os.environ, "JAVA_HOME": str(args.jdk)})


with tempfile.TemporaryDirectory() as folder:
    work = Path(folder)
    aapt2, unsigned, aligned = args.tools / "aapt2", work / "unsigned.apk", work / "aligned.apk"

    run(aapt2, "compile", "--dir", HERE / "res", "-o", work / "res.zip")
    run(aapt2, "link", "-I", android_jar, "--manifest", HERE / "AndroidManifest.xml", "-o", unsigned, work / "res.zip")

    sources = sorted((HERE / "src").rglob("*.java"))
    run(args.jdk / "bin" / "javac", "--release", "11", "-Xlint:-options", "-cp", android_jar, "-d", work / "classes", *sources)
    run(java, "-cp", args.tools / "lib" / "d8.jar", "com.android.tools.r8.D8", "--release", "--min-api", MIN_SDK,
        "--lib", android_jar, "--output", work, *sorted((work / "classes").rglob("*.class")))

    with zipfile.ZipFile(unsigned, "a", zipfile.ZIP_DEFLATED) as apk:
        apk.write(work / "classes.dex", "classes.dex")
        for file in sorted((ROOT / "web").rglob("*")):
            if file.is_file():
                apk.write(file, "assets/web/" + file.relative_to(ROOT / "web").as_posix())

    run(args.tools / "zipalign", "-f", "4", unsigned, aligned)
    signed = work / "signed.apk"
    run(java, "-jar", args.tools / "lib" / "apksigner.jar", "sign", "--ks", args.keystore,
        "--ks-pass", f"file:{args.password_file}", "--min-sdk-version", MIN_SDK, "--out", signed, aligned)
    args.out.parent.mkdir(exist_ok=True)
    shutil.copy(signed, args.out)

print(f"Built {args.out} ({args.out.stat().st_size // 1024} KB)")
