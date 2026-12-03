const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');

exports.writeOutputs = function writeOutputs(files) {
  for (const [file, contents] of Object.entries(files)) {
    const target = path.join(root, file);
    if (process.argv.includes('--check')) {
      if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n') !== contents) {
        console.error(`Outdated generated contract: ${file}`);
        process.exitCode = 1;
      }
    } else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, contents);
    }
  }
};
