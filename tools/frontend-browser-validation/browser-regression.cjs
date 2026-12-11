"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const { chromium } = require("playwright");

const axePath = require.resolve("axe-core/axe.min.js");

const [
    buildDirectory,
    outputDirectory,
    reportPath
] = process.argv.slice(2);

const build = path.resolve(buildDirectory);
const output = path.resolve(outputDirectory);

const screenshots = path.join(output, "screenshots");

const results = [];

const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf"
};

function log(message) {
    const line = String(message);

    fs.appendFileSync(
        reportPath,
        line + "\r\n",
        "utf8"
    );

    console.log(line);
}

function startServer() {
    const server = http.createServer((req, res) => {
        try {
            if (!["GET", "HEAD"].includes(req.method)) {
                res.writeHead(405);
                return res.end();
            }

            const url = new URL(
                req.url,
                "http://127.0.0.1"
            );

            const decoded = decodeURIComponent(
                url.pathname
            );

            let target = path.resolve(
                build,
                "." + decoded
            );

            if (
                target !== build &&
                !target.startsWith(build + path.sep)
            ) {
                res.writeHead(403);
                return res.end();
            }

            if (
                !fs.existsSync(target) ||
                !fs.statSync(target).isFile()
            ) {
                if (
                    decoded.startsWith("/assets/") ||
                    path.extname(decoded) ||
                    decoded.startsWith("/api/")
                ) {
                    res.writeHead(404);
                    return res.end();
                }

                target = path.join(build, "index.html");
            }

            const stat = fs.statSync(target);

            res.writeHead(200, {
                "Content-Type":
                    mime[path.extname(target)] ||
                    "application/octet-stream",
                "Content-Length": stat.size,
                "Cache-Control": "no-store"
            });

            if (req.method === "HEAD") {
                return res.end();
            }

            fs.createReadStream(target).pipe(res);

        } catch {
            res.writeHead(500);
            res.end();
        }
    });

    return new Promise((resolve, reject) => {
        server.once("error", reject);

        server.listen(0, "127.0.0.1", () => {
            resolve(server);
        });
    });
}

const routes = [
    { name: "home", url: "/" },
    { name: "books", url: "/books" },
    { name: "programs", url: "/programs" },
    { name: "blog", url: "/blog" },
    { name: "about", url: "/about" },
    { name: "contact", url: "/contact" },
    { name: "support", url: "/support" },
    { name: "faq", url: "/faq" },
    { name: "delivery-returns", url: "/delivery-returns" },
    { name: "privacy-policy", url: "/privacy-policy" },
    { name: "terms", url: "/terms" },
    { name: "login", url: "/login" },
    { name: "register", url: "/register" },
    { name: "forgot-password", url: "/forgot-password" },
    { name: "reset-password", url: "/reset-password" },
    { name: "cart", url: "/cart" },
    { name: "checkout", url: "/checkout" },
    { name: "order-success", url: "/checkout/success" },
    { name: "account", url: "/account" },
    { name: "orders", url: "/account/orders" },
    { name: "my-programs", url: "/account/programs" },
    { name: "newsletter-confirm", url: "/newsletter/confirm" },
    { name: "newsletter-unsubscribe", url: "/newsletter/unsubscribe" },
    { name: "not-found", url: "/__sue_validation_missing_page__" }
];

const viewports = [
    {
        name: "desktop",
        width: 1440,
        height: 900
    },
    {
        name: "tablet",
        width: 768,
        height: 1024
    },
    {
        name: "mobile",
        width: 390,
        height: 844
    }
];

function timeout(promise, milliseconds, label) {
    let timer;

    return Promise.race([
        promise,
        new Promise((_, reject) => {
            timer = setTimeout(() => {
                reject(new Error(label + " timed out"));
            }, milliseconds);
        })
    ]).finally(() => clearTimeout(timer));
}

async function inspectPage(page) {
    return page.evaluate(async () => {
        await Promise.race([
            document.fonts.ready,
            new Promise(resolve => setTimeout(resolve, 2500))
        ]);

        const root = document.documentElement;
        const body = document.body;

        const visible = element => {
            const style = getComputedStyle(element);
            const rect = element.getBoundingClientRect();

            return (
                style.display !== "none" &&
                style.visibility !== "hidden" &&
                rect.width > 0 &&
                rect.height > 0
            );
        };

        const images = Array.from(document.images)
            .filter(visible)
            .map(image => ({
                src: image.currentSrc || image.src,
                loaded:
                    image.complete &&
                    image.naturalWidth > 0,
                complete: image.complete,
                alt: image.getAttribute("alt"),
                width: image.naturalWidth,
                height: image.naturalHeight
            }));

        const headings = Array.from(
            document.querySelectorAll("h1,h2")
        )
            .filter(visible)
            .slice(0, 8)
            .map(element => ({
                tag: element.tagName,
                text: element.textContent.trim().slice(0, 120),
                font: getComputedStyle(element).fontFamily
            }));

        const overflowElements = Array.from(
            document.querySelectorAll("body *")
        )
            .filter(element => {
                if (!visible(element)) {
                    return false;
                }

                const rect = element.getBoundingClientRect();

                return (
                    rect.right > root.clientWidth + 3 ||
                    rect.left < -3
                );
            })
            .slice(0, 15)
            .map(element => ({
                tag: element.tagName,
                className: String(
                    element.className?.baseVal ||
                    element.className ||
                    ""
                ).slice(0, 160)
            }));

        const backgroundImages = Array.from(
            document.querySelectorAll("body *")
        )
            .filter(visible)
            .map(element => ({
                className: String(
                    element.className?.baseVal ||
                    element.className ||
                    ""
                ).slice(0, 160),
                background: getComputedStyle(element).backgroundImage
            }))
            .filter(item => item.background.includes("url("))
            .slice(0, 30);

        const fonts = Array.from(document.fonts)
            .map(font => ({
                family: font.family,
                status: font.status,
                weight: font.weight
            }));

        return {
            title: document.title,
            url: location.pathname,
            bodyTextLength: body?.innerText.trim().length || 0,
            rootMounted: Boolean(
                document.querySelector("#root")?.children.length
            ),
            viewportWidth: root.clientWidth,
            scrollWidth: root.scrollWidth,
            horizontalOverflow:
                root.scrollWidth > root.clientWidth + 3,
            overflowElements,
            bodyFont: getComputedStyle(body).fontFamily,
            headings,
            fonts,
            images,
            backgroundImages,
            brokenImages: images.filter(
                image => image.complete && !image.loaded
            ),
            pendingImages: images.filter(
                image => !image.complete
            ),
            visibleLinks: Array.from(
                document.querySelectorAll("a[href]")
            ).filter(visible).length,
            visibleButtons: Array.from(
                document.querySelectorAll("button")
            ).filter(visible).length
        };
    });
}

async function run() {
    let server;
    let browser;

    try {
        server = await startServer();

        const origin =
            "http://127.0.0.1:" +
            server.address().port;

        log("Local isolated preview: " + origin);

        browser = await chromium.launch({
            headless: true
        });

        log("[PASS] Chromium launched.");

        let index = 0;

        const total = routes.length * viewports.length;

        for (const viewport of viewports) {
            const context = await browser.newContext({
                viewport: {
                    width: viewport.width,
                    height: viewport.height
                },
                deviceScaleFactor: 1,
                reducedMotion: "reduce",
                serviceWorkers: "block",
                acceptDownloads: false
            });

            const blocked = [];

            await context.route("**/*", async route => {
                const request = route.request();

                let requestUrl;

                try {
                    requestUrl = new URL(request.url());
                } catch {
                    return route.abort();
                }

                const method = request.method();

                const allowed =
                    requestUrl.origin === origin &&
                    ["GET", "HEAD"].includes(method) &&
                    !requestUrl.pathname.startsWith("/api/");

                if (allowed) {
                    return route.continue();
                }

                blocked.push({
                    method,
                    origin: requestUrl.origin,
                    path: requestUrl.pathname
                });

                return route.abort("blockedbyclient");
            });

            // Prevent application WebSocket connections.
            await context.routeWebSocket(
                "**/*",
                socket => socket.close()
            );

            try {
                for (const route of routes) {
                    index++;

                    const label =
                        viewport.name + "/" + route.name;

                    log(
                        "[" + index + "/" + total +
                        "] Testing " + label
                    );

                    const page = await context.newPage();

                    page.setDefaultTimeout(5000);
                    page.setDefaultNavigationTimeout(12000);

                    const pageErrors = [];
                    const consoleErrors = [];
                    const localFailures = [];

                    const blockedStart = blocked.length;

                    page.on("pageerror", error => {
                        pageErrors.push(
                            String(error.message).slice(0, 500)
                        );
                    });

                    page.on("console", message => {
                        if (message.type() === "error") {
                            consoleErrors.push(
                                message.text().slice(0, 500)
                            );
                        }
                    });

                    page.on("response", response => {
                        const url = new URL(response.url());

                        if (
                            url.origin === origin &&
                            url.pathname.startsWith("/assets/") &&
                            response.status() >= 400
                        ) {
                            localFailures.push({
                                path: url.pathname,
                                status: response.status()
                            });
                        }
                    });

                    const result = {
                        route: route.url,
                        name: route.name,
                        viewport: viewport.name,
                        pageErrors,
                        consoleErrors,
                        localFailures,
                        status: "completed"
                    };

                    try {
                        const response = await page.goto(
                            origin + route.url,
                            {
                                waitUntil: "domcontentloaded"
                            }
                        );

                        result.httpStatus =
                            response?.status() || null;

                        await page.waitForTimeout(700);

                        await page.locator("#root").waitFor({
                            state: "attached",
                            timeout: 5000
                        });

                        result.metrics = await inspectPage(page);

                        const screenshotPath = path.join(
                            screenshots,
                            viewport.name + "-" +
                            route.name + ".png"
                        );

                        await page.screenshot({
                            path: screenshotPath,
                            fullPage: true,
                            animations: "disabled",
                            timeout: 10000
                        });

                        result.screenshot = screenshotPath;

                        // Screen representative routes on desktop.
                        if (
                            viewport.name === "desktop" &&
                            [
                                "home",
                                "books",
                                "login",
                                "cart",
                                "contact",
                                "not-found"
                            ].includes(route.name)
                        ) {
                            await page.addScriptTag({
                                path: axePath
                            });

                            const accessibility = await timeout(
                                page.evaluate(async () => {
                                    return window.axe.run(
                                        document,
                                        {
                                            runOnly: {
                                                type: "tag",
                                                values: [
                                                    "wcag2a",
                                                    "wcag2aa",
                                                    "wcag21aa"
                                                ]
                                            }
                                        }
                                    );
                                }),
                                15000,
                                "Accessibility screening"
                            );

                            result.accessibility =
                                accessibility.violations.map(
                                    violation => ({
                                        id: violation.id,
                                        impact: violation.impact,
                                        description:
                                            violation.description,
                                        affectedNodes:
                                            violation.nodes.length,
                                        targets:
                                            violation.nodes
                                                .slice(0, 10)
                                                .map(node => node.target)
                                    })
                                );
                        }

                        // Keyboard-focus screening.
                        if (
                            route.name === "home" ||
                            route.name === "login"
                        ) {
                            await page.keyboard.press("Tab");

                            result.keyboardFocus =
                                await page.evaluate(() => {
                                    const element =
                                        document.activeElement;

                                    if (!element) {
                                        return null;
                                    }

                                    const style =
                                        getComputedStyle(element);

                                    return {
                                        tag: element.tagName,
                                        className:
                                            String(element.className),
                                        outlineStyle:
                                            style.outlineStyle,
                                        outlineWidth:
                                            style.outlineWidth,
                                        boxShadow:
                                            style.boxShadow
                                    };
                                });
                        }

                    } catch (error) {
                        result.status = "error";
                        result.error = String(error.message);
                    } finally {
                        result.blockedRequests =
                            blocked.slice(blockedStart);

                        results.push(result);

                        const metrics = result.metrics;

                        if (result.status === "error") {
                            log(
                                "  [ERROR] " +
                                result.error
                            );
                        } else {
                            log(
                                "  Mounted: " +
                                metrics.rootMounted +
                                " | Overflow: " +
                                metrics.horizontalOverflow +
                                " | Broken images: " +
                                metrics.brokenImages.length +
                                " | JS exceptions: " +
                                pageErrors.length +
                                " | Blocked requests: " +
                                result.blockedRequests.length
                            );
                        }

                        fs.writeFileSync(
                            path.join(
                                output,
                                "browser-results.json"
                            ),
                            JSON.stringify(results, null, 2)
                        );

                        await page.close();
                    }
                }
            } finally {
                await context.close();
            }
        }

        const summary = {
            attempted: results.length,

            completed: results.filter(
                result => result.status === "completed"
            ).length,

            executionErrors: results.filter(
                result => result.status === "error"
            ).length,

            blankOrUnmounted: results.filter(
                result =>
                    result.metrics &&
                    (
                        !result.metrics.rootMounted ||
                        result.metrics.bodyTextLength === 0
                    )
            ).length,

            overflowPages: results.filter(
                result =>
                    result.metrics?.horizontalOverflow
            ).length,

            pagesWithBrokenImages: results.filter(
                result =>
                    result.metrics?.brokenImages.length > 0
            ).length,

            pagesWithJavaScriptExceptions: results.filter(
                result => result.pageErrors.length > 0
            ).length,

            pagesWithLocalAssetFailures: results.filter(
                result => result.localFailures.length > 0
            ).length,

            accessibilityViolations: results.reduce(
                (count, result) =>
                    count +
                    (result.accessibility?.length || 0),
                0
            ),

            screenshots: results.filter(
                result => Boolean(result.screenshot)
            ).length,

            blockedRequests: results.reduce(
                (count, result) =>
                    count + result.blockedRequests.length,
                0
            ),

            liveApiIntegrationTested: false,
            realTransactionsTested: false,
            visualApproval: false
        };

        fs.writeFileSync(
            path.join(output, "browser-summary.json"),
            JSON.stringify(summary, null, 2)
        );

        log("");
        log("BROWSER TEST SUMMARY");

        for (const [key, value] of Object.entries(summary)) {
            log(key + ": " + value);
        }

    } finally {
        if (browser) {
            await browser.close();
        }

        if (server) {
            await new Promise(resolve => server.close(resolve));
        }
    }
}

run().catch(error => {
    log("[FATAL] " + String(error.stack || error));
    process.exitCode = 1;
});