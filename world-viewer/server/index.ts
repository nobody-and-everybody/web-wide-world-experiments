import express from 'express';
import path from 'path';
import send from 'send';
import * as url from 'url';
import * as http from 'http';
import * as https from 'https';
import * as fs from 'fs';

const filename = url.fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);
const app = express();

// 设置安全相关的响应头
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    next();
});

// HTTPS配置
const httpsOptions = {
    key: fs.readFileSync(path.join(dirname, 'certificates', 'key.pem')),
    cert: fs.readFileSync(path.join(dirname, 'certificates', 'cert.pem'))
};

// HTTP重定向到HTTPS
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!req.secure) {
        return res.redirect(302, `https://${req.headers.host}${req.url}`);
    }
    next();
});

// 阻止访问 server 目录
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.url.startsWith('/server/')) {
        return res.status(403).send('Forbidden');
    }
    next();
});

// 使用 send 库处理文件请求
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
    }
    
    send(req, req.url, {
        root: path.join(dirname, '..'),
        index: false,
        etag: true,
        lastModified: true,
        cacheControl: true,
        dotfiles: 'deny'
    })
    .on('error', (err: Error & { status?: number }) => {
        if (err.status === 404) return next();
        next(err);
    })
    .pipe(res);
});

// 设置静态文件目录
app.use(express.static(path.join(dirname, '..'), {
    setHeaders: (res: express.Response) => {
        res.set('Accept-Ranges', 'bytes');
    }
}));

// 设置所有路由都返回 index.html，以支持 SPA
app.get('*', (req: express.Request, res: express.Response) => {
    res.sendFile(path.join(dirname, '..', 'index.html'));
});

const httpPort: number = process.env.HTTP_PORT ? parseInt(process.env.HTTP_PORT, 10) : 80;
const httpsPort: number = process.env.HTTPS_PORT ? parseInt(process.env.HTTPS_PORT, 10) : 443;

// 创建 HTTPS 服务器
https.createServer(httpsOptions, app).listen(httpsPort, () => {
    console.log(`HTTPS Server is running on https://localhost:${httpsPort}`);
});

// 创建 HTTP 服务器 (用于重定向到 HTTPS)
http.createServer(app).listen(httpPort, () => {
    console.log(`HTTP Server is running on http://localhost:${httpPort}`);
});