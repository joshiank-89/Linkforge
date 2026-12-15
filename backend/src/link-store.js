import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { isAllowedCode, parseHttpUrl } from './validation.js';

async function readLinks(dataFile) {
  let contents;

  try {
    contents = await readFile(dataFile, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return new Map();
    }
    throw error;
  }

  let entries;

  try {
    const data = JSON.parse(contents);
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      entries = Object.entries(data);
    }
  } catch {
    throw new Error('The link data file contains invalid JSON.');
  }

  if (!entries) {
    throw new Error('The link data file contains invalid link records.');
  }

  const links = new Map();
  for (const [code, value] of entries) {
    const url = parseHttpUrl(value);
    if (!isAllowedCode(code) || !url) {
      throw new Error('The link data file contains invalid link records.');
    }

    links.set(code, url.href);
  }

  return links;
}

async function writeLinks(dataFile, links) {
  const directory = dirname(dataFile);
  const temporaryFile = join(directory, `.${basename(dataFile)}.${randomUUID()}.tmp`);

  await mkdir(directory, { recursive: true });
  const file = await open(temporaryFile, 'wx', 0o600);

  try {
    try {
      await file.writeFile(`${JSON.stringify(Object.fromEntries(links), null, 2)}\n`, 'utf8');
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(temporaryFile, dataFile);
  } catch (error) {
    await unlink(temporaryFile).catch(() => {});
    throw error;
  }
}

export function createLinkStore(filePath) {
  const dataFile = resolve(filePath);
  let pendingWrite = Promise.resolve();

  function queueWrite(updateLinks) {
    const write = pendingWrite.then(async () => updateLinks(await readLinks(dataFile)));
    pendingWrite = write.catch(() => {});
    return write;
  }

  return {
    async find(code) {
      return (await readLinks(dataFile)).get(code);
    },

    create(url, alias) {
      return queueWrite(async (links) => {
        if (alias !== undefined && links.has(alias)) {
          return null;
        }

        let code = alias;
        if (code === undefined) {
          do {
            code = randomBytes(6).toString('base64url');
          } while (!isAllowedCode(code) || links.has(code));
        }

        links.set(code, url);
        await writeLinks(dataFile, links);
        return code;
      });
    },

    remove(code) {
      return queueWrite(async (links) => {
        if (!links.delete(code)) {
          return false;
        }

        await writeLinks(dataFile, links);
        return true;
      });
    },
  };
}
