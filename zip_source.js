
const AdmZip = require('adm-zip');
const path = require('path');
const fs = require('fs');

const SOURCE_DIR = process.cwd();
const DEST_ZIP = String.raw`C:\Users\LG\.gemini\antigravity\brain\350200bd-0d23-42ee-951d-11b3eb47312c\dividend-checker-source.zip`;

const EXCLUDE_DIRS = ['node_modules', '.next', '.git', '.vscode', '.idea'];
const EXCLUDE_FILES = ['package-lock.json', 'CORPCODE_CACHE.json', 'zip_source.py', 'zip_source.js'];

async function zipProject() {
    console.log(`Zipping ${SOURCE_DIR} to ${DEST_ZIP}...`);
    try {
        const zip = new AdmZip();

        // Add files manually to control exclusions
        function addFolder(dir, zipPath) {
            const files = fs.readdirSync(dir);
            for (const file of files) {
                const fullPath = path.join(dir, file);
                const stat = fs.statSync(fullPath);

                if (stat.isDirectory()) {
                    if (EXCLUDE_DIRS.includes(file)) continue;
                    // Add empty folder or recurse? adm-zip adds folders handling file paths
                    addFolder(fullPath, zipPath ? path.join(zipPath, file) : file);
                } else {
                    if (EXCLUDE_FILES.includes(file)) continue;
                    // zip.addLocalFile(fullPath, zipPath); // This adds to root if zipPath is empty, or sets zipPath? 
                    // addLocalFile(localPath, zipPath, zipName)
                    // zipPath in addLocalFile is the internal path in zip.
                    zip.addLocalFile(fullPath, zipPath || "");
                    console.log(`Added ${path.join(zipPath || "", file)}`);
                }
            }
        }

        addFolder(SOURCE_DIR, "");

        zip.writeZip(DEST_ZIP);
        console.log("Done.");
    } catch (e) {
        console.error("Error creating zip:", e);
        process.exit(1);
    }
}

zipProject();
