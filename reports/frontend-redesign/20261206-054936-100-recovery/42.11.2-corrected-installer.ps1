& {
    $ErrorActionPreference = 'Stop'

    $root = 'C:\ved\sue'
    $frontend = Join-Path $root 'frontend'
    $src = Join-Path $frontend 'src'

    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'

    $output = Join-Path $root "reports\frontend-redesign\$stamp"
    $backup = Join-Path $root "backups\frontend-redesign\42.11-$stamp"

    New-Item -ItemType Directory -Path $output -Force | Out-Null
    New-Item -ItemType Directory -Path $backup -Force | Out-Null

    $report = Join-Path $output '42.11-unified-page-banners.txt'
    $manifestPath = Join-Path $output '42.11-source-integrity-manifest.json'

    $previousManifest = Join-Path $root `
        'reports\frontend-redesign\20261206-044024-860\42.9-source-integrity-manifest.json'

    $expectedHash = '7050DEE0AAD0E3057DB1B5992E1DD19887F48E66D4E444CC60C43AAED713EB31'

    $utf8 = New-Object System.Text.UTF8Encoding($false)

    $files = [ordered]@{}

    $attempted = New-Object 'System.Collections.Generic.List[string]'

    $committed = $false
    $buildPassed = $false
    $rollbackFailures = 0

    Start-Transcript -Path $report -Force

    function Assert-Check {
        param(
            [bool]$Condition,
            [string]$Message
        )

        if (-not $Condition) {
            throw $Message
        }

        Write-Host "[PASS] $Message" -ForegroundColor Green
    }

    function Get-Inventory {
        @(
            Get-ChildItem -LiteralPath $src `
                -Recurse -File -Force |
                Sort-Object FullName |
                ForEach-Object {
                    [PSCustomObject]@{
                        path = $_.FullName.Substring(
                            $src.Length + 1
                        )
                        sha256 = (
                            Get-FileHash `
                                -LiteralPath $_.FullName `
                                -Algorithm SHA256
                        ).Hash
                    }
                }
        )
    }

    function Install-Source {
        param(
            [string]$RelativePath,
            [string]$Content
        )

        $destination = Join-Path $src $RelativePath
        $parent = Split-Path -Parent $destination

        New-Item -ItemType Directory `
            -Path $parent -Force | Out-Null

        $temporary = Join-Path $parent (
            '.banner-' +
            [Guid]::NewGuid().ToString('N') +
            '.tmp'
        )

        $atomicBackup = Join-Path $backup (
            'atomic-' +
            [Guid]::NewGuid().ToString('N') +
            '.bak'
        )

        [IO.File]::WriteAllText(
            $temporary,
            $Content,
            $utf8
        )

        $attempted.Add($RelativePath)

        try {
            if (Test-Path -LiteralPath $destination) {
                [IO.File]::Replace(
                    $temporary,
                    $destination,
                    $atomicBackup
                )
            }
            else {
                [IO.File]::Move(
                    $temporary,
                    $destination
                )
            }
        }
        finally {
            if (Test-Path -LiteralPath $temporary) {
                Remove-Item -LiteralPath $temporary -Force
            }
        }

        Assert-Check (
            [IO.File]::ReadAllText($destination) -ceq $Content
        ) "Installed: $RelativePath"
    }

    try {
        Write-Host ('=' * 78)
        Write-Host 'SUE - STEP 42.11'
        Write-Host 'UNIFIED COMPACT PAGE BANNERS'
        Write-Host ('=' * 78)

        # ======================================================
        # 1. RECONCILE AUTHORITATIVE SOURCE BASELINE
        # ======================================================

        Write-Host "`n1. RECONCILE SOURCE BASELINE"

        Assert-Check (
            Test-Path -LiteralPath $previousManifest
        ) 'Previous committed manifest exists.'

        Assert-Check (
            (Get-FileHash -LiteralPath $previousManifest).Hash -eq
            $expectedHash
        ) 'Previous manifest SHA256 verified.'

        $previous = Get-Content `
            -LiteralPath $previousManifest -Raw |
            ConvertFrom-Json

        Assert-Check (
            $previous.committed -eq $true -and
            $previous.buildPassed -eq $true
        ) 'Previous baseline committed.'

        $baseline = @(Get-Inventory)

        Assert-Check (
            $baseline.Count -eq 231
        ) 'Current source inventory: 231 files.'

        $allowedChange = 'components\layout\CinematicLayout.css'

        foreach ($file in $previous.files) {
            $path = Join-Path $src $file.path

            Assert-Check (
                Test-Path -LiteralPath $path
            ) "Source exists: $($file.path)"

            $actualHash = (
                Get-FileHash -LiteralPath $path
            ).Hash

            if ($actualHash -ne $file.sha256) {
                if ($file.path -ne $allowedChange) {
                    throw "Unexpected source change: $($file.path)"
                }

                $footerCss = [IO.File]::ReadAllText($path)

                Assert-Check (
                    $footerCss.Contains(
                        'BEGIN SUE FOOTER CORRECTION 42.10.1'
                    )
                ) 'Latest footer correction located.'

                Write-Host (
                    '[RECONCILED] Authorized footer stylesheet change.'
                )
            }
        }

        $baselinePath = Join-Path $output `
            '42.11-reconciled-baseline.json'

        [IO.File]::WriteAllText(
            $baselinePath,
            (
                [ordered]@{
                    project = 'SUE'
                    step = '42.11-baseline'
                    fileCount = $baseline.Count
                    files = $baseline
                } | ConvertTo-Json -Depth 10
            ),
            $utf8
        )

        # ======================================================
        # 2. VERIFY LOCAL PHOTOGRAPHY
        # ======================================================

        Write-Host "`n2. VERIFY LOCAL BANNER PHOTOGRAPHS"

        $images = @(
            'books-collection.jpg',
            'wellness-interior.jpg',
            'journal-editorial.jpg',
            'about-story.jpg',
            'contact-interior.jpg',
            'home-reading.jpg'
        )

        Add-Type -AssemblyName System.Drawing

        foreach ($imageName in $images) {
            $imagePath = Join-Path $src `
                "assets\images\editorial\$imageName"

            Assert-Check (
                Test-Path -LiteralPath $imagePath
            ) "Image exists: $imageName"

            $image = $null

            try {
                $image = [System.Drawing.Image]::FromFile(
                    $imagePath
                )

                Assert-Check (
                    $image.Width -gt 0 -and
                    $image.Height -gt 0
                ) "Image decodes: $imageName"

                Write-Host (
                    "  Dimensions: $($image.Width) x $($image.Height)"
                )
            }
            finally {
                if ($null -ne $image) {
                    $image.Dispose()
                }
            }
        }

        # ======================================================
        # 3. VERIFY PAGE ARCHITECTURE
        # ======================================================

        Write-Host "`n3. DISCOVER EXISTING PAGE HEADERS"

        $pageDefinitions = [ordered]@{
            books = 'BooksPage'
            programs = 'ProgramsPage'
            journal = 'BlogPage'
            about = 'AboutPage'
            contact = 'ContactPage'
            support = 'SupportPage'
            faq = 'FAQPage'
            delivery = 'DeliveryReturnsPage'
            privacy = 'PrivacyPolicyPage'
            terms = 'TermsPage'
            cart = 'CartPage'
            account = 'AccountPage'
            orders = 'OrdersPage'
            'my-programs' = 'MyProgramsPage'
        }

        $selectorManifest = [ordered]@{}

        foreach ($key in $pageDefinitions.Keys) {
            $componentName = $pageDefinitions[$key]

            $matches = @(
                Get-ChildItem `
                    -LiteralPath (Join-Path $src 'pages') `
                    -Recurse -File -Filter "$componentName.jsx"
            )

            Assert-Check (
                $matches.Count -eq 1
            ) "Page located: $componentName"

            $pageSource = [IO.File]::ReadAllText(
                $matches[0].FullName
            )

            $classes = @(
                [regex]::Matches(
                    $pageSource,
                    '\b[A-Za-z][A-Za-z0-9_-]*\b'
                ) |
                    ForEach-Object { $_.Value } |
                    Where-Object {
                        $_ -match '^(sue-|[a-z]+-page)' -and
                        $_ -match '(?:-hero|-page-header|-page-heading|-page-intro)$'
                    } |
                    Sort-Object -Unique
            )

            $selectorManifest[$key] = @(
                $classes |
                    ForEach-Object { ".$_" }
            )

            Write-Host "`nPage: $componentName"

            foreach ($class in $classes) {
                Write-Host "  Header candidate: .$class"
            }

            if ($classes.Count -eq 0) {
                Write-Host (
                    '  [REVIEW] No existing header selector discovered.'
                ) -ForegroundColor Yellow
            }
        }

        $selectorPath = Join-Path $output `
            'page-banner-selectors.json'

        [IO.File]::WriteAllText(
            $selectorPath,
            (
                $selectorManifest |
                    ConvertTo-Json -Depth 10
            ),
            $utf8
        )

        # ======================================================
        # 4. COMPLETE SOURCE BACKUP
        # ======================================================

        Write-Host "`n4. CREATE COMPLETE SOURCE BACKUP"

        $backupSource = Join-Path $backup 'src'

        Copy-Item -LiteralPath $src `
            -Destination $backupSource -Recurse

        foreach ($file in $baseline) {
            $path = Join-Path $backupSource $file.path

            if (
                -not (Test-Path -LiteralPath $path) -or
                (Get-FileHash -LiteralPath $path).Hash -ne
                $file.sha256
            ) {
                throw "Backup verification failed: $($file.path)"
            }
        }

        Write-Host '[PASS] Complete 231-file backup verified.'

        # ======================================================
        # 5. PAGE BANNER CONFIGURATION
        # ======================================================

        Write-Host "`n5. PREPARE PAGE BANNER CONFIGURATION"

        $configSource = @'
import booksImage from '../../assets/images/editorial/books-collection.jpg'
import wellnessImage from '../../assets/images/editorial/wellness-interior.jpg'
import journalImage from '../../assets/images/editorial/journal-editorial.jpg'
import aboutImage from '../../assets/images/editorial/about-story.jpg'
import contactImage from '../../assets/images/editorial/contact-interior.jpg'
import readingImage from '../../assets/images/editorial/home-reading.jpg'

export const BANNER_FALLBACK_IMAGE = readingImage

export const PAGE_BANNERS = {
    books: {
        title: 'Explore our books',
        breadcrumb: 'Books',
        eyebrow: 'The SUE collection',
        description: 'Discover meaningful stories for every chapter of life.',
        image: booksImage,
        variant: 'editorial',
    },

    programs: {
        title: 'Wellness programmes',
        breadcrumb: 'Wellness',
        eyebrow: 'Make space for yourself',
        description: 'Explore opportunities for reflection, wellbeing and personal growth.',
        image: wellnessImage,
        variant: 'editorial',
    },

    journal: {
        title: 'The SUE journal',
        breadcrumb: 'Journal',
        eyebrow: 'Stories and reflections',
        description: 'Thoughtful perspectives and inspiration for everyday life.',
        image: journalImage,
        variant: 'editorial',
    },

    about: {
        title: 'Our story',
        breadcrumb: 'About us',
        eyebrow: 'Discover SUE',
        description: 'A space to read, reflect, connect and grow.',
        image: aboutImage,
        variant: 'editorial',
    },

    contact: {
        title: 'Get in touch',
        breadcrumb: 'Contact',
        description: 'We welcome your questions, ideas and feedback.',
        image: contactImage,
        variant: 'standard',
    },

    support: {
        title: 'How can we help?',
        breadcrumb: 'Support',
        description: 'Find assistance and answers to your questions.',
        image: contactImage,
        variant: 'standard',
    },

    faq: {
        title: 'Frequently asked questions',
        breadcrumb: 'FAQs',
        description: 'Helpful answers, all in one place.',
        variant: 'compact',
    },

    delivery: {
        title: 'Delivery and returns',
        breadcrumb: 'Delivery and returns',
        description: 'Everything you need to know about receiving and returning your orders.',
        variant: 'compact',
    },

    privacy: {
        title: 'Privacy policy',
        breadcrumb: 'Privacy policy',
        variant: 'compact',
    },

    terms: {
        title: 'Terms and conditions',
        breadcrumb: 'Terms and conditions',
        variant: 'compact',
    },

    cart: {
        title: 'Your shopping cart',
        breadcrumb: 'Shopping cart',
        variant: 'compact',
    },

    account: {
        title: 'My account',
        breadcrumb: 'My account',
        variant: 'compact',
    },

    orders: {
        title: 'My orders',
        breadcrumb: 'My orders',
        parent: {
            label: 'My account',
            to: '/account',
        },
        variant: 'compact',
    },

    'my-programs': {
        title: 'My programmes',
        breadcrumb: 'My programmes',
        parent: {
            label: 'My account',
            to: '/account',
        },
        variant: 'compact',
    },
}

const ROUTES = {
    '/books': 'books',
    '/programs': 'programs',
    '/programmes': 'programs',
    '/wellness': 'programs',
    '/blog': 'journal',
    '/journal': 'journal',
    '/about': 'about',
    '/about-us': 'about',
    '/contact': 'contact',
    '/contact-us': 'contact',
    '/support': 'support',
    '/faq': 'faq',
    '/faqs': 'faq',
    '/frequently-asked-questions': 'faq',
    '/delivery': 'delivery',
    '/delivery-returns': 'delivery',
    '/delivery-and-returns': 'delivery',
    '/privacy': 'privacy',
    '/privacy-policy': 'privacy',
    '/terms': 'terms',
    '/terms-and-conditions': 'terms',
    '/terms-of-service': 'terms',
    '/cart': 'cart',
    '/account': 'account',
    '/account/orders': 'orders',
    '/account/programs': 'my-programs',
    '/account/programmes': 'my-programs',
    '/account/my-programs': 'my-programs',
}

export function resolvePageBanner(pathname) {
    const normalized =
        pathname.replace(/\/+$/, '').toLowerCase() || '/'

    const key = ROUTES[normalized]

    if (!key) return null

    return {
        key,
        ...PAGE_BANNERS[key],
    }
}
'@

        $files['components\common\pageBanner.config.js'] = `
            $configSource

        # ======================================================
        # 6. SHARED BREADCRUMBS
        # ======================================================

        Write-Host "`n6. PREPARE SHARED BREADCRUMB COMPONENT"

        $breadcrumbsSource = @'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'

export default function PageBreadcrumbs({ items = [] }) {
    if (!items.length) return null

    return (
        <nav
            className="sue-page-breadcrumbs"
            aria-label="Breadcrumb"
        >
            <ol>
                {items.map((item, index) => {
                    const current = index === items.length - 1

                    return (
                        <li key={`${item.label}-${index}`}>
                            {index > 0 && (
                                <ChevronRight
                                    size={12}
                                    aria-hidden="true"
                                />
                            )}

                            {current ? (
                                <span aria-current="page">
                                    {item.label}
                                </span>
                            ) : item.to ? (
                                <Link to={item.to}>
                                    {item.label}
                                </Link>
                            ) : (
                                <span>{item.label}</span>
                            )}
                        </li>
                    )
                })}
            </ol>
        </nav>
    )
}
'@

        $files['components\common\PageBreadcrumbs.jsx'] = `
            $breadcrumbsSource

        # ======================================================
        # 7. SHARED PAGE BANNER
        # ======================================================

        Write-Host "`n7. PREPARE REUSABLE PAGE BANNER"

        $bannerSource = @'
import {
    useEffect,
    useRef,
    useState,
} from 'react'

import PageBreadcrumbs from './PageBreadcrumbs.jsx'

import {
    BANNER_FALLBACK_IMAGE,
} from './pageBanner.config.js'

import './PageBanner.css'

export default function PageBanner({
    title,
    eyebrow,
    description,
    image,
    imageAlt = '',
    variant = 'standard',
    breadcrumbs = [],
    headingLevel = 1,
}) {
    const rootRef = useRef(null)

    const [imageSource, setImageSource] = useState(image)
    const [imageUnavailable, setImageUnavailable] = useState(false)

    useEffect(() => {
        setImageSource(image)
        setImageUnavailable(false)
    }, [image])

    useEffect(() => {
        const element = rootRef.current

        if (!element) return undefined

        if (
            window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches
        ) {
            return undefined
        }

        if (typeof element.animate !== 'function') {
            return undefined
        }

        const animation = element.animate(
            [
                {
                    opacity: 0.88,
                    transform: 'translateY(4px)',
                },
                {
                    opacity: 1,
                    transform: 'translateY(0)',
                },
            ],
            {
                duration: 260,
                easing: 'ease-out',
            }
        )

        return () => animation.cancel()
    }, [title])

    function handleImageError() {
        if (imageSource !== BANNER_FALLBACK_IMAGE) {
            setImageSource(BANNER_FALLBACK_IMAGE)
            return
        }

        setImageUnavailable(true)
    }

    const Heading = headingLevel === 1 ? 'h1' : 'h2'

    const showImage =
        Boolean(imageSource)
        && !imageUnavailable
        && variant !== 'compact'

    return (
        <section
            ref={rootRef}
            className={[
                'sue-unified-page-banner',
                `sue-unified-page-banner--${variant}`,
                showImage
                    ? 'sue-unified-page-banner--with-image'
                    : '',
            ].filter(Boolean).join(' ')}
            aria-label={title}
        >
            <div className="sue-page-banner-inner">
                <div className="sue-page-banner-content">
                    <PageBreadcrumbs items={breadcrumbs} />

                    {eyebrow && (
                        <p className="sue-page-banner-eyebrow">
                            {eyebrow}
                        </p>
                    )}

                    <Heading className="sue-page-banner-title">
                        {title}
                    </Heading>

                    {description && (
                        <p className="sue-page-banner-description">
                            {description}
                        </p>
                    )}
                </div>

                {showImage && (
                    <div className="sue-page-banner-media">
                        <img
                            src={imageSource}
                            alt={imageAlt}
                            decoding="async"
                            loading="eager"
                            onError={handleImageError}
                        />
                    </div>
                )}
            </div>
        </section>
    )
}
'@

        $files['components\common\PageBanner.jsx'] = `
            $bannerSource

        # ======================================================
        # 8. COMPACT BANNER STYLESHEET
        # ======================================================

        Write-Host "`n8. PREPARE COMPACT RESPONSIVE STYLES"

        $bannerCss = @'
/* =====================================================
   SUE - UNIFIED COMPACT PAGE BANNERS
   ===================================================== */

.sue-unified-page-banner {
    --banner-paper: #f1ede5;
    --banner-ink: #28332b;
    --banner-muted: #62675e;
    --banner-accent: #756347;
    --banner-border: #ded8cc;

    display: block;
    position: relative;

    box-sizing: border-box;
    width: 100%;
    height: auto;
    min-height: 0;

    margin: 0;
    padding: 0;

    background: var(--banner-paper);
    color: var(--banner-ink);

    border-bottom: 1px solid var(--banner-border);
    overflow: hidden;
}

.sue-unified-page-banner *,
.sue-unified-page-banner *::before,
.sue-unified-page-banner *::after {
    box-sizing: border-box;
}

.sue-unified-page-banner .sue-page-banner-inner {
    display: grid;
    grid-template-columns: minmax(0, 1fr);

    align-items: center;

    width: 100%;
    max-width: 1280px;

    min-height: 0;
    height: auto;

    margin: 0 auto;
    padding: 24px 32px;

    gap: 24px;
}

.sue-unified-page-banner--with-image
.sue-page-banner-inner {
    grid-template-columns:
        minmax(0, 1.55fr)
        minmax(0, 1fr);
}

.sue-unified-page-banner .sue-page-banner-content {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;

    width: 100%;
    min-width: 0;
    max-width: none;

    gap: 8px;

    padding: 0;
    margin: 0;

    text-align: left;
}

.sue-unified-page-banner .sue-page-breadcrumbs {
    display: block;
    width: 100%;

    padding: 0;
    margin: 0 0 4px;

    font-family: "DM Sans", Arial, sans-serif;
    font-size: 12px;
    line-height: 1.5;
    letter-spacing: normal;
    text-transform: none;
}

.sue-unified-page-banner .sue-page-breadcrumbs ol {
    display: flex;
    flex-wrap: wrap;
    align-items: center;

    gap: 7px;

    padding: 0;
    margin: 0;

    list-style: none;
}

.sue-unified-page-banner .sue-page-breadcrumbs li {
    display: inline-flex;
    align-items: center;

    gap: 7px;

    padding: 0;
    margin: 0;

    color: var(--banner-muted);
}

.sue-unified-page-banner .sue-page-breadcrumbs a {
    color: var(--banner-muted);
    text-decoration: none;
}

.sue-unified-page-banner .sue-page-breadcrumbs a:hover {
    color: var(--banner-ink);
    text-decoration: underline;
}

.sue-unified-page-banner
.sue-page-breadcrumbs [aria-current="page"] {
    color: var(--banner-ink);
    font-weight: 500;
}

.sue-unified-page-banner p.sue-page-banner-eyebrow {
    display: block;

    width: auto;
    max-width: 100%;

    margin: 0;
    padding: 0;

    font-family: "DM Sans", Arial, sans-serif !important;
    font-size: 10px !important;
    font-weight: 600;
    line-height: 1.5 !important;

    letter-spacing: 0.10em !important;
    text-transform: uppercase;
    text-align: left;

    color: var(--banner-accent);
}

.sue-unified-page-banner .sue-page-banner-title {
    display: block;

    width: 100%;
    max-width: 680px;

    margin: 0 !important;
    padding: 0 !important;

    font-family: "Libre Baskerville", Georgia, serif !important;
    font-size: clamp(28px, 3vw, 40px) !important;
    font-weight: 400 !important;
    font-style: normal;
    font-stretch: normal;

    line-height: 1.18 !important;
    letter-spacing: -0.025em !important;
    word-spacing: normal !important;

    text-transform: none !important;
    text-align: left !important;

    white-space: normal;
    overflow-wrap: break-word;

    color: var(--banner-ink);
}

.sue-unified-page-banner p.sue-page-banner-description {
    display: block;

    width: 100%;
    max-width: 540px;

    margin: 0 !important;
    padding: 0 !important;

    font-family: "DM Sans", Arial, sans-serif !important;
    font-size: 14px !important;
    font-weight: 400 !important;

    line-height: 1.6 !important;
    letter-spacing: normal !important;
    word-spacing: normal !important;

    text-transform: none !important;
    text-align: left !important;

    color: var(--banner-muted);
}

.sue-unified-page-banner .sue-page-banner-media {
    display: block;
    position: relative;

    width: 100%;
    height: 156px;
    min-height: 0;

    padding: 0;
    margin: 0;

    overflow: hidden;

    background: #e4ded2;
    border-radius: 3px;
}

.sue-unified-page-banner .sue-page-banner-media img {
    display: block;

    width: 100% !important;
    height: 100% !important;
    max-width: none;

    margin: 0;
    padding: 0;

    object-fit: cover;
    object-position: center;

    transform: none;
}

.sue-unified-page-banner--standard
.sue-page-banner-media {
    height: 136px;
}

.sue-unified-page-banner--standard
.sue-page-banner-title {
    font-size: clamp(27px, 2.7vw, 36px) !important;
}

.sue-unified-page-banner--compact {
    background: #f7f4ed;
}

.sue-unified-page-banner--compact
.sue-page-banner-inner {
    padding-top: 20px;
    padding-bottom: 20px;
}

.sue-unified-page-banner--compact
.sue-page-banner-title {
    font-size: clamp(25px, 2.5vw, 32px) !important;
}

.sue-unified-page-banner a:focus-visible {
    outline: 2px solid var(--banner-accent);
    outline-offset: 3px;
}

/* Existing decorative headers are suppressed only when
   the shared banner controller explicitly marks them. */

.sue-banner-replaced {
    display: none !important;
}

/* Tablet */

@media (max-width: 900px) {
    .sue-unified-page-banner .sue-page-banner-inner {
        padding: 22px 24px;
        gap: 20px;
    }

    .sue-unified-page-banner .sue-page-banner-media {
        height: 140px;
    }
}

/* Mobile: compact split presentation where space permits. */

@media (max-width: 600px) {
    .sue-unified-page-banner .sue-page-banner-inner {
        padding: 18px 18px;
        gap: 14px;
    }

    .sue-unified-page-banner--with-image
    .sue-page-banner-inner {
        grid-template-columns:
            minmax(0, 1fr)
            minmax(86px, 30%);
    }

    .sue-unified-page-banner .sue-page-banner-content {
        gap: 6px;
    }

    .sue-unified-page-banner .sue-page-banner-title {
        font-size: clamp(23px, 5.5vw, 29px) !important;
        line-height: 1.2 !important;
    }

    .sue-unified-page-banner p.sue-page-banner-description {
        font-size: 12px !important;
        line-height: 1.5 !important;
    }

    .sue-unified-page-banner .sue-page-banner-media {
        height: 118px;
    }

    .sue-unified-page-banner .sue-page-breadcrumbs {
        font-size: 11px;
    }

    .sue-unified-page-banner p.sue-page-banner-eyebrow {
        font-size: 9px !important;
    }
}

@media (max-width: 360px) {
    .sue-unified-page-banner--with-image
    .sue-page-banner-inner {
        grid-template-columns: minmax(0, 1fr);
    }

    .sue-unified-page-banner .sue-page-banner-media {
        height: 100px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .sue-unified-page-banner,
    .sue-unified-page-banner * {
        animation: none !important;
        transition: none !important;
    }
}

@media print {
    .sue-page-banner-media,
    .sue-page-breadcrumbs {
        display: none !important;
    }

    .sue-unified-page-banner {
        background: white;
        color: black;
    }
}
'@

        $files['components\common\PageBanner.css'] = `
            $bannerCss

        # ======================================================
        # 9. ROUTE-AWARE BANNER CONTROLLER
        # ======================================================

        Write-Host "`n9. PREPARE ROUTE-AWARE BANNER INTEGRATION"

        $selectorJson = $selectorManifest |
            ConvertTo-Json -Depth 10 -Compress

        $controllerSource = @'
import {
    useEffect,
    useState,
} from 'react'

import { useLocation } from 'react-router-dom'

import PageBanner from '../common/PageBanner.jsx'

import {
    resolvePageBanner,
} from '../common/pageBanner.config.js'

const EXISTING_HEADERS = __SELECTOR_MANIFEST__

const PROTECTED_CONTENT = [
    'form',
    'input',
    'select',
    'textarea',
    'button',
    '[role="button"]',
    '[role="alert"]',
    '[role="status"]',
    '[aria-live]',
    'video',
    'audio',
    'iframe',
    '[contenteditable="true"]',
    'a[href]',
].join(',')

function isReplaceableHeader(element) {
    if (!element) return false

    if (
        element.matches(
            'main, article, form, nav, aside, footer'
        )
    ) {
        return false
    }

    if (
        element.matches(PROTECTED_CONTENT)
        || element.querySelector(PROTECTED_CONTENT)
    ) {
        return false
    }

    // Only replace a header containing an actual page title.
    // Do not hide arbitrary sections or functional content.

    const heading = element.querySelector('h1')

    return Boolean(heading)
}

export default function RoutePageBanner({ mainRef }) {
    const { pathname } = useLocation()

    const configuration = resolvePageBanner(pathname)

    const [inspection, setInspection] = useState({
        pathname: null,
        ready: false,
        replaceable: false,
        hasHeading: false,
    })

    useEffect(() => {
        const main = mainRef.current

        if (!configuration || !main) {
            return undefined
        }

        const marked = new Set()

        let frame = 0

        const inspect = () => {
            const selectors =
                EXISTING_HEADERS[configuration.key] || []

            const candidates = selectors.length
                ? [...main.querySelectorAll(selectors.join(','))]
                : []

            const candidate = candidates.find(
                isReplaceableHeader
            )

            for (const element of marked) {
                if (element !== candidate) {
                    element.classList.remove(
                        'sue-banner-replaced'
                    )

                    marked.delete(element)
                }
            }

            if (candidate) {
                candidate.classList.add(
                    'sue-banner-replaced'
                )

                marked.add(candidate)
            }

            const hasHeading = [...main.querySelectorAll('h1')]
                .some(heading => {
                    if (
                        heading.closest('.sue-unified-page-banner')
                    ) {
                        return false
                    }

                    return !heading.closest(
                        '.sue-banner-replaced'
                    )
                })

            setInspection(previous => {
                const next = {
                    pathname,
                    ready: true,
                    replaceable: Boolean(candidate),
                    hasHeading,
                }

                if (
                    previous.pathname === next.pathname
                    && previous.ready === next.ready
                    && previous.replaceable === next.replaceable
                    && previous.hasHeading === next.hasHeading
                ) {
                    return previous
                }

                return next
            })
        }

        const scheduleInspection = () => {
            cancelAnimationFrame(frame)

            frame = requestAnimationFrame(inspect)
        }

        inspect()

        const observer = new MutationObserver(
            scheduleInspection
        )

        observer.observe(main, {
            childList: true,
            subtree: true,
        })

        return () => {
            observer.disconnect()
            cancelAnimationFrame(frame)

            for (const element of marked) {
                element.classList.remove(
                    'sue-banner-replaced'
                )
            }
        }
    }, [pathname, mainRef, configuration?.key])

    if (
        !configuration
        || !inspection.ready
        || inspection.pathname !== pathname
    ) {
        return null
    }

    // Preserve existing headings when the original header
    // contains functional controls or links.

    if (
        inspection.hasHeading
        && !inspection.replaceable
    ) {
        return null
    }

    const breadcrumbs = [
        {
            label: 'Home',
            to: '/',
        },
        ...(configuration.parent
            ? [configuration.parent]
            : []),
        {
            label: configuration.breadcrumb,
        },
    ]

    return (
        <PageBanner
            key={pathname}
            title={configuration.title}
            eyebrow={configuration.eyebrow}
            description={configuration.description}
            image={configuration.image}
            variant={configuration.variant}
            breadcrumbs={breadcrumbs}
            headingLevel={
                inspection.hasHeading ? 2 : 1
            }
        />
    )
}
'@

        $controllerSource = $controllerSource.Replace(
            '__SELECTOR_MANIFEST__',
            $selectorJson
        )

        $files['components\layout\RoutePageBanner.jsx'] = `
            $controllerSource

        # ======================================================
        # 10. MAIN LAYOUT INTEGRATION
        # ======================================================

        Write-Host "`n10. INTEGRATE SHARED BANNERS INTO MAIN LAYOUT"

        $layoutPath = 'components\layout\MainLayout.jsx'

        $layoutFullPath = Join-Path $src $layoutPath

        $layoutSource = [IO.File]::ReadAllText(
            $layoutFullPath
        )

        Assert-Check (
            -not $layoutSource.Contains('RoutePageBanner')
        ) 'Page banner controller not previously registered.'

        $outletPattern = '\{\s*children\s*\?\?\s*<Outlet\s*/>\s*\}'

        $outletMatches = [regex]::Matches(
            $layoutSource,
            $outletPattern
        )

        Assert-Check (
            $outletMatches.Count -eq 1
        ) 'Exact existing page outlet located.'

        $outletMarker = $outletMatches[0].Value

        $updatedLayout = (
            "import RoutePageBanner from './RoutePageBanner.jsx'" +
            "`r`n" +
            $layoutSource.Replace(
                $outletMarker,
                (
                    '<RoutePageBanner mainRef={mainRef} />' +
                    "`r`n                " +
                    $outletMarker
                )
            )
        )

        foreach ($contract in @(
            '<Header',
            '<Footer',
            '<CartDrawer',
            '<RouteLifecycle',
            '<GlobalPortalRoots',
            '<CinematicMotion',
            '<CinematicJournalMotion',
            '<CinematicInformationMotion',
            '<CinematicCommerceMotion',
            '<EditorialImageReliability',
            '<RoutePageBanner',
            'id="main-content"'
        )) {
            Assert-Check (
                $updatedLayout.Contains($contract)
            ) "Global layout contract preserved: $contract"
        }

        $files[$layoutPath] = $updatedLayout

        # ======================================================
        # 11. ATOMIC INSTALLATION
        # ======================================================

        Write-Host "`n11. INSTALL UNIFIED PAGE BANNER SYSTEM"

        foreach ($relativePath in $files.Keys) {
            Install-Source `
                -RelativePath $relativePath `
                -Content $files[$relativePath]
        }

        # ======================================================
        # 12. SOURCE INTEGRITY
        # ======================================================

        Write-Host "`n12. VERIFY PROTECTED SOURCE"

        $protectedCount = 0

        foreach ($file in $baseline) {
            if ($files.Contains($file.path)) {
                continue
            }

            $path = Join-Path $src $file.path

            if (
                -not (Test-Path -LiteralPath $path) -or
                (Get-FileHash -LiteralPath $path).Hash -ne
                $file.sha256
            ) {
                throw "Unauthorized modification: $($file.path)"
            }

            $protectedCount++
        }

        Write-Host (
            "[PASS] All $protectedCount protected original files unchanged."
        )

        $finalInventory = @(Get-Inventory)

        Assert-Check (
            $finalInventory.Count -eq 236
        ) 'Expected final source inventory: 236 files.'

        # ======================================================
        # 13. PRODUCTION BUILD
        # ======================================================

        Write-Host "`n13. EXECUTE PRODUCTION BUILD"

        $vite = Join-Path $frontend `
            'node_modules\vite\bin\vite.js'

        Assert-Check (
            Test-Path -LiteralPath $vite
        ) 'Local Vite compiler exists.'

        $node = (Get-Command node.exe).Source

        $stdout = Join-Path $output 'vite-stdout.log'
        $stderr = Join-Path $output 'vite-stderr.log'

        $buildDirectory = Join-Path $output 'build-validation'

        $process = Start-Process `
            -FilePath $node `
            -ArgumentList (
                '"' + $vite +
                '" build --outDir "' +
                $buildDirectory + '"'
            ) `
            -WorkingDirectory $frontend `
            -RedirectStandardOutput $stdout `
            -RedirectStandardError $stderr `
            -NoNewWindow `
            -Wait `
            -PassThru

        Get-Content -LiteralPath $stdout
        Get-Content -LiteralPath $stderr

        Assert-Check (
            $process.ExitCode -eq 0
        ) 'Production build completed successfully.'

        $buildPassed = $true

        # ======================================================
        # 14. COMMIT UPDATED SOURCE MANIFEST
        # ======================================================

        Write-Host "`n14. COMMIT UPDATED SOURCE BASELINE"

        $manifest = [ordered]@{
            project = 'SUE'
            step = '42.11'
            committed = $true
            buildPassed = $true
            browserApproved = $false
            createdAt = (Get-Date).ToString('o')
            fileCount = $finalInventory.Count
            files = $finalInventory
        }

        [IO.File]::WriteAllText(
            $manifestPath,
            (
                $manifest |
                    ConvertTo-Json -Depth 10
            ),
            $utf8
        )

        $saved = Get-Content `
            -LiteralPath $manifestPath -Raw |
            ConvertFrom-Json

        Assert-Check (
            $saved.committed -eq $true -and
            $saved.fileCount -eq 236
        ) 'Committed source manifest verified.'

        $committed = $true

        Write-Host "Manifest: $manifestPath"

        Write-Host "Manifest SHA256: $(
            (Get-FileHash -LiteralPath $manifestPath).Hash
        )"
    }
    catch {
        Write-Host "`n[FAIL] $($_.Exception.Message)" `
            -ForegroundColor Red

        Write-Host "`nROLLBACK"

        for (
            $index = $attempted.Count - 1;
            $index -ge 0;
            $index--
        ) {
            $relativePath = $attempted[$index]

            $destination = Join-Path $src $relativePath

            $original = Join-Path `
                (Join-Path $backup 'src') `
                $relativePath

            try {
                if (Test-Path -LiteralPath $original) {
                    Copy-Item -LiteralPath $original `
                        -Destination $destination -Force

                    Assert-Check (
                        (Get-FileHash -LiteralPath $destination).Hash -eq
                        (Get-FileHash -LiteralPath $original).Hash
                    ) "Restored: $relativePath"
                }
                elseif (Test-Path -LiteralPath $destination) {
                    Remove-Item `
                        -LiteralPath $destination -Force

                    Write-Host "[RESTORED] Removed: $relativePath"
                }
            }
            catch {
                $rollbackFailures++

                Write-Host "[ROLLBACK FAIL] $relativePath" `
                    -ForegroundColor Red
            }
        }

        if (Test-Path -LiteralPath $manifestPath) {
            Remove-Item -LiteralPath $manifestPath -Force
        }

        $committed = $false
    }
    finally {
        Write-Host "`n$('=' * 78)"
        Write-Host "Committed: $committed"
        Write-Host "Build passed: $buildPassed"
        Write-Host "Rollback failures: $rollbackFailures"
        Write-Host 'Configured banner pages: 14'
        Write-Host 'Original page JSX: Untouched'
        Write-Host 'Footer correction: Preserved'
        Write-Host 'Backend: Untouched'
        Write-Host 'Admin: Untouched'
        Write-Host 'Database: Untouched'
        Write-Host 'Dependencies: Untouched'
        Write-Host 'Browser approval: Pending'
        Write-Host "Backup: $backup"
        Write-Host "Report: $report"

        if ($committed) {
            Write-Host 'STEP 42.11: PASSED' `
                -ForegroundColor Green
        }
        else {
            Write-Host 'STEP 42.11: FAILED' `
                -ForegroundColor Red
        }

        Write-Host ('=' * 78)

        Stop-Transcript | Out-Null

        Start-Process -FilePath 'notepad.exe' `
            -ArgumentList "`"$report`""
    }
}