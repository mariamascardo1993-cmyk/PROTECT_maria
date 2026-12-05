const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const PROJECT_ROOT = __dirname;
const MOBILE_ROOT = path.resolve(PROJECT_ROOT, '..', 'Protect_mobile');
const PORT = Number(process.argv[2] || 5501);
const CLIENTS = new Set();
const RELOADABLE_EXTENSIONS = new Set(['.html', '.css', '.js', '.mjs', '.json', '.png', '.jpg', '.jpeg', '.svg']);
const IGNORED_DIRECTORIES = new Set(['.git', 'node_modules', 'browser-test-profile']);
const MIME_TYPES = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml'
};

let reloadTimer;

function isWithin(root, target) {
    return target === root || target.startsWith(`${root}${path.sep}`);
}

function resolveFile(pathname) {
    const parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
    let root = PROJECT_ROOT;

    if (parts[0] === 'Protect_mobile') {
        root = MOBILE_ROOT;
        parts.shift();
    }

    if (root === PROJECT_ROOT && parts.length === 0) {
        parts.push('signin', 'sign-in.html');
    }

    const target = path.resolve(root, ...parts);
    return isWithin(root, target) ? target : null;
}

function broadcastReload() {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
        for (const client of CLIENTS) {
            client.write('data: reload\n\n');
        }
    }, 180);
}

function startWatcher(root) {
    const watcher = fs.watch(root, { recursive: true }, (_eventType, filename) => {
        if (!filename) return;

        const relativePath = filename.toString();
        const segments = relativePath.split(/[\\/]/);
        if (segments.some(segment => IGNORED_DIRECTORIES.has(segment))) return;
        if (!RELOADABLE_EXTENSIONS.has(path.extname(relativePath).toLowerCase())) return;

        broadcastReload();
    });

    watcher.on('error', error => {
        console.error(`File watcher failed for ${root}:`, error);
    });
}

const liveClientScript = '<script>new EventSource("/__live").addEventListener("message", () => location.reload());</script>';

const server = http.createServer((request, response) => {
    let requestUrl;
    try {
        requestUrl = new URL(request.url, `http://${request.headers.host}`);
    } catch (error) {
        response.writeHead(400);
        response.end('Invalid request URL');
        return;
    }

    if (requestUrl.pathname === '/__live') {
        response.writeHead(200, {
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
            'Content-Type': 'text/event-stream'
        });
        response.write(': connected\n\n');
        CLIENTS.add(response);
        request.on('close', () => CLIENTS.delete(response));
        return;
    }

    let file;
    try {
        file = resolveFile(requestUrl.pathname);
    } catch (error) {
        response.writeHead(400);
        response.end('Invalid file path');
        return;
    }

    if (!file) {
        response.writeHead(403);
        response.end('Forbidden');
        return;
    }

    fs.stat(file, (statError, stats) => {
        if (statError) {
            const status = statError.code === 'ENOENT' || statError.code === 'ENOTDIR' ? 404 : 500;
            if (status === 500) console.error(`Unable to inspect ${file}:`, statError);
            response.writeHead(status);
            response.end(status === 404 ? 'Not found' : 'Unable to inspect file');
            return;
        }

        if (!stats.isFile()) {
            response.writeHead(404);
            response.end('Not found');
            return;
        }

        fs.readFile(file, (readError, contents) => {
            if (readError) {
                console.error(`Unable to read ${file}:`, readError);
                response.writeHead(500);
                response.end('Unable to read file');
                return;
            }

            const extension = path.extname(file).toLowerCase();
            const body = extension === '.html'
                ? contents.toString('utf8').replace(/<\/body>/i, `${liveClientScript}</body>`)
                : contents;

            response.writeHead(200, {
                'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
                'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
                Expires: '0',
                Pragma: 'no-cache'
            });
            response.end(body);
        });
    });
});

server.listen(PORT, '127.0.0.1', () => {
    startWatcher(PROJECT_ROOT);
    if (fs.existsSync(MOBILE_ROOT)) startWatcher(MOBILE_ROOT);
    console.log(`Open http://127.0.0.1:${PORT}/signin/sign-in.html`);
    console.log('Watching project files for changes; connected pages will reload automatically.');
});
