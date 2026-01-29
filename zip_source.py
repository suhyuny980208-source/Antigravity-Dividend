
import os
import zipfile
import traceback

SOURCE_DIR = r"C:\Users\LG\.gemini\antigravity\scratch\dividend-checker"
DEST_ZIP = r"C:\Users\LG\.gemini\antigravity\brain\350200bd-0d23-42ee-951d-11b3eb47312c\dividend-checker-source.zip"

EXCLUDE_DIRS = {'node_modules', '.next', '.git', '.vscode', '.idea'}
EXCLUDE_FILES = {'package-lock.json', 'CORPCODE_CACHE.json'}

def zip_project(source, dest):
    print(f"Zipping {source} to {dest}...")
    try:
        with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED) as zipf:
            for root, dirs, files in os.walk(source):
                dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
                for file in files:
                    if file in EXCLUDE_FILES:
                        continue
                    file_path = os.path.join(root, file)
                    rel_path = os.path.relpath(file_path, source)
                    print(f"Adding {rel_path}")
                    zipf.write(file_path, rel_path)
        print("Done.")
    except Exception:
        traceback.print_exc()
        exit(1)

if __name__ == "__main__":
    zip_project(SOURCE_DIR, DEST_ZIP)
