& {
    $ErrorActionPreference = 'Stop'

    $root = 'C:\ved\sue'
    $frontend = Join-Path $root 'frontend'
    $src = Join-Path $frontend 'src'

    $baselinePath = Join-Path $root `
        'reports\frontend-redesign\20261206-035149-173\42.1.2-source-integrity-manifest.json'

    $expectedHash = '056FCC925B683F751A07323AD963FFD13B0DCA0C68829504C892F0C217DACF9D'

    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'

    $output = Join-Path $root `
        "reports\frontend-redesign\$stamp"

    $backup = Join-Path $root `
        "backups\frontend-redesign\42.2-$stamp"

    New-Item -ItemType Directory -Path $output -Force |
        Out-Null

    $report = Join-Path $output '42.2-cinematic-homepage.txt'

    $utf8 = New-Object System.Text.UTF8Encoding($false)

    $committed = $false
    $buildPassed = $false
    $rollbackFailures = 0
    $attempted = New-Object 'System.Collections.Generic.List[string]'
    $originals = @{}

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

    function Write-Source {
        param(
            [string]$RelativePath,
            [string]$Content
        )

        $destination = Join-Path $src $RelativePath
        $temporary = "$destination.$stamp.tmp"

        if (Test-Path -LiteralPath $destination) {
            $originals[$RelativePath] = $true
        }
        else {
            $originals[$RelativePath] = $false
        }

        $attempted.Add($RelativePath)

        try {
            [IO.File]::WriteAllText(
                $temporary,
                $Content,
                $utf8
            )

            if (Test-Path -LiteralPath $destination) {
                [IO.File]::Replace(
                    $temporary,
                    $destination,
                    "$destination.$stamp.atomic-backup"
                )

                Remove-Item -LiteralPath `
                    "$destination.$stamp.atomic-backup" -Force
            }
            else {
                [IO.File]::Move(
                    $temporary,
                    $destination
                )
            }

            Write-Host "[INSTALLED] $RelativePath"
        }
        finally {
            if (Test-Path -LiteralPath $temporary) {
                Remove-Item -LiteralPath $temporary -Force
            }
        }
    }

    try {
        Write-Host ('=' * 76)
        Write-Host 'SUE - STEP 42.2'
        Write-Host 'CINEMATIC FOUNDATION AND HOMEPAGE'
        Write-Host ('=' * 76)

        Write-Host "`n1. VERIFY RECOVERED BASELINE"

        Assert-Check (
            Test-Path -LiteralPath $baselinePath
        ) 'Recovered baseline exists.'

        Assert-Check (
            (Get-FileHash -LiteralPath $baselinePath).Hash `
                -eq $expectedHash
        ) 'Recovered manifest SHA256 verified.'

        $baseline = Get-Content `
            -LiteralPath $baselinePath `
            -Raw | ConvertFrom-Json

        $current = @(
            Get-ChildItem -LiteralPath $src `
                -Recurse -File -Force
        )

        Assert-Check (
            $current.Count -eq $baseline.fileCount
        ) 'Original source inventory verified.'

        foreach ($file in $baseline.files) {
            $path = Join-Path $src $file.path

            if (
                -not (Test-Path -LiteralPath $path) -or
                (Get-FileHash -LiteralPath $path).Hash `
                    -ne $file.sha256
            ) {
                throw "Baseline mismatch: $($file.path)"
            }
        }

        Write-Host '[PASS] All 213 source hashes verified.'

        Write-Host "`n2. VERIFY LOCAL PHOTOGRAPHY"

        $images = @(
            'home-reading.jpg',
            'books-collection.jpg',
            'wellness-interior.jpg',
            'journal-editorial.jpg',
            'about-story.jpg',
            'contact-interior.jpg'
        )

        foreach ($image in $images) {
            Assert-Check (
                Test-Path -LiteralPath `
                    "$src\assets\images\editorial\$image"
            ) "Local image exists: $image"
        }

        Assert-Check (
            Test-Path -LiteralPath `
                "$frontend\node_modules\vite\bin\vite.js"
        ) 'Local Vite compiler exists.'

        Write-Host "`n3. PREPARE PROTECTED BACKUP"

        New-Item -ItemType Directory -Path $backup -Force |
            Out-Null

        Copy-Item -LiteralPath $src `
            -Destination "$backup\src" `
            -Recurse -Force

        foreach ($file in $baseline.files) {
            $copy = Join-Path "$backup\src" $file.path

            Assert-Check (
                (Get-FileHash -LiteralPath $copy).Hash `
                    -eq $file.sha256
            ) "Backup verified: $($file.path)"
        }

        Write-Host "`n4. PREPARE CINEMATIC COMPONENT"

        $cinematicHome = @'
import {
    useEffect,
    useRef,
    useState,
} from 'react'

import readingImage from '../../assets/images/editorial/home-reading.jpg'
import booksImage from '../../assets/images/editorial/books-collection.jpg'
import wellnessImage from '../../assets/images/editorial/wellness-interior.jpg'
import journalImage from '../../assets/images/editorial/journal-editorial.jpg'
import storyImage from '../../assets/images/editorial/about-story.jpg'

import './CinematicHome.css'

const photographs = {
    Books: booksImage,
    Wellness: wellnessImage,
    Journal: journalImage,
    'Our story': storyImage,
}

const chapterCopy = {
    Books: 'Every page opens another possibility.',
    Wellness: 'Make room for what matters.',
    Journal: 'Thoughts worth returning to.',
    'Our story': 'A little more meaning in every day.',
}

function ChapterImage({ label }) {
    const image = photographs[label]

    if (!image) return null

    return (
        <figure className="sue-cinema-photograph">
            <img
                src={image}
                alt=""
                loading="lazy"
                decoding="async"
            />
            <figcaption>
                {chapterCopy[label]}
            </figcaption>
        </figure>
    )
}

export default function CinematicHome({
    sections = [],
    labels = {},
    renderSection,
}) {
    const rootRef = useRef(null)
    const progressRef = useRef(null)
    const [active, setActive] = useState(null)

    useEffect(() => {
        const root = rootRef.current

        if (!root) return undefined

        const chapters = Array.from(
            root.querySelectorAll('[data-cinema-chapter]')
        )

        let frame = 0

        const updateProgress = () => {
            const rect = root.getBoundingClientRect()

            const distance = Math.max(
                1,
                rect.height - window.innerHeight
            )

            const progress = Math.max(
                0,
                Math.min(1, -rect.top / distance)
            )

            if (progressRef.current) {
                progressRef.current.style.transform =
                    `scaleX(${progress})`
            }

            const readingLine = window.innerHeight * 0.4

            let current = chapters[0]

            for (const chapter of chapters) {
                if (
                    chapter.getBoundingClientRect().top
                    <= readingLine
                ) {
                    current = chapter
                }
            }

            setActive(
                current?.dataset.cinemaChapter ?? null
            )
        }

        const schedule = () => {
            window.cancelAnimationFrame(frame)
            frame = window.requestAnimationFrame(
                updateProgress
            )
        }

        window.addEventListener(
            'scroll',
            schedule,
            { passive: true }
        )

        window.addEventListener('resize', schedule)

        const resizeObserver =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(schedule)
                : null

        resizeObserver?.observe(root)

        schedule()

        return () => {
            window.cancelAnimationFrame(frame)
            window.removeEventListener('scroll', schedule)
            window.removeEventListener('resize', schedule)
            resizeObserver?.disconnect()
        }
    }, [sections])

    function moveImage(event) {
        if (
            event.pointerType !== 'mouse' ||
            window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches
        ) {
            return
        }

        const element = event.currentTarget
        const bounds = element.getBoundingClientRect()

        if (!bounds.width || !bounds.height) return

        const x = (
            (event.clientX - bounds.left) /
            bounds.width - 0.5
        ) * 14

        const y = (
            (event.clientY - bounds.top) /
            bounds.height - 0.5
        ) * 14

        element.style.setProperty('--cinema-x', `${x}px`)
        element.style.setProperty('--cinema-y', `${y}px`)
    }

    function resetImage(event) {
        event.currentTarget.style.setProperty(
            '--cinema-x', '0px'
        )

        event.currentTarget.style.setProperty(
            '--cinema-y', '0px'
        )
    }

    function navigateChapter(event, key) {
        const target = document.getElementById(
            `sue-chapter-${key}`
        )

        if (!target) return

        event.preventDefault()

        target.focus({ preventScroll: true })

        target.scrollIntoView({
            behavior: window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches ? 'instant' : 'smooth',
            block: 'start',
        })
    }

    return (
        <div className="sue-cinema" ref={rootRef}>
            <div
                className="sue-cinema-progress"
                aria-hidden="true"
            >
                <span ref={progressRef} />
            </div>

            <div className="sue-cinema-masthead">
                <span>Books. Wellness. Growth.</span>
                <span>THE SUE EDITION</span>
                <span>Read. Reflect. Discover.</span>
            </div>

            <nav
                className="sue-cinema-navigation"
                aria-label="Homepage chapters"
            >
                {sections.map((section, index) => (
                    <a
                        key={section.key}
                        href={`#sue-chapter-${section.key}`}
                        aria-current={
                            active === String(section.key)
                                ? 'location'
                                : undefined
                        }
                        onClick={(event) =>
                            navigateChapter(event, section.key)
                        }
                    >
                        <small>
                            {String(index + 1).padStart(2, '0')}
                        </small>

                        {labels[section.key] ?? section.key}
                    </a>
                ))}
            </nav>

            {sections.map((section, index) => {
                const label = labels[section.key] ?? section.key
                const isHero = label === 'Introduction'

                return (
                    <section
                        key={section.key}
                        id={`sue-chapter-${section.key}`}
                        data-cinema-chapter={section.key}
                        className={[
                            'sue-cinema-chapter',
                            isHero
                                ? 'sue-cinema-chapter--hero'
                                : '',
                        ].filter(Boolean).join(' ')}
                        tabIndex={-1}
                        aria-label={label}
                    >
                        {!isHero && (
                            <div className="sue-cinema-chapter-label">
                                <span>
                                    CHAPTER {String(index + 1)
                                        .padStart(2, '0')}
                                </span>
                                <span>{label}</span>
                            </div>
                        )}

                        {photographs[label] && (
                            <div
                                className="sue-cinema-image-stage"
                                onPointerMove={moveImage}
                                onPointerLeave={resetImage}
                            >
                                <ChapterImage label={label} />
                            </div>
                        )}

                        <div className="sue-cinema-content">
                            {renderSection(section)}
                        </div>

                        {isHero && (
                            <div className="sue-cinema-interlude">
                                <img
                                    src={readingImage}
                                    alt=""
                                    loading="lazy"
                                    decoding="async"
                                />

                                <div>
                                    <span>THE QUIET MOMENT</span>
                                    <p>
                                        There is more to discover
                                        in the pages ahead.
                                    </p>
                                </div>
                            </div>
                        )}
                    </section>
                )
            })}
        </div>
    )
}
'@

        $cinematicCss = @'
.sue-home-page .sue-cinema {
    --cinema-paper: #f7f4ed;
    --cinema-ink: #252b26;
    --cinema-muted: #5d655b;
    --cinema-accent: #756347;
    --cinema-line: #d8d3c8;

    position: relative;
    width: 100%;
    min-width: 0;
    background: var(--cinema-paper);
    color: var(--cinema-ink);
    font-family: var(--font-body, sans-serif);
}

.sue-cinema *,
.sue-cinema *::before,
.sue-cinema *::after {
    box-sizing: border-box;
}

.sue-cinema-progress {
    position: fixed;
    inset: 0 0 auto;
    height: 3px;
    z-index: 90;
    pointer-events: none;
}

.sue-cinema-progress span {
    display: block;
    height: 100%;
    width: 100%;
    background: #756347;
    transform: scaleX(0);
    transform-origin: left;
}

.sue-cinema-masthead {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 1rem;
    padding: 1.3rem clamp(1.25rem, 5vw, 6rem);
    border-bottom: 1px solid var(--cinema-line);
    font-size: .68rem;
    letter-spacing: .12em;
    text-transform: uppercase;
}

.sue-cinema-masthead span:last-child {
    text-align: right;
}

.sue-cinema-masthead span:nth-child(2) {
    font-weight: 700;
}

.sue-cinema-navigation {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: .5rem clamp(1rem, 3vw, 3rem);
    padding: 1rem;
    background: var(--cinema-paper);
    border-bottom: 1px solid var(--cinema-line);
}

.sue-cinema-navigation a {
    display: inline-flex;
    align-items: center;
    gap: .5rem;
    min-height: 44px;
    padding: .5rem 0;
    color: var(--cinema-muted);
    text-decoration: none;
    font-size: .82rem;
    border-bottom: 1px solid transparent;
    transition: color 200ms, border-color 200ms;
}

.sue-cinema-navigation a small {
    font-size: .6rem;
    color: var(--cinema-accent);
}

.sue-cinema-navigation a:hover,
.sue-cinema-navigation a[aria-current] {
    color: var(--cinema-ink);
    border-bottom-color: var(--cinema-accent);
}

.sue-cinema-navigation a:focus-visible {
    outline: 2px solid var(--cinema-accent);
    outline-offset: 4px;
}

.sue-cinema-chapter {
    position: relative;
    min-width: 0;
    scroll-margin-top: 120px;
    border-bottom: 1px solid var(--cinema-line);
}

.sue-cinema-chapter:focus {
    outline: none;
}

.sue-cinema-chapter:focus-visible {
    outline: 2px solid var(--cinema-accent);
    outline-offset: -2px;
}

.sue-cinema-chapter-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 2rem clamp(1.25rem, 6vw, 7rem);
    font-size: .7rem;
    text-transform: uppercase;
    letter-spacing: .17em;
    color: var(--cinema-muted);
}

.sue-cinema-image-stage {
    --cinema-x: 0px;
    --cinema-y: 0px;

    padding-inline: clamp(1.25rem, 6vw, 7rem);
}

.sue-cinema-photograph {
    position: relative;
    isolation: isolate;
    margin: 0;
    overflow: hidden;
    min-height: 280px;
    height: clamp(280px, 36vw, 520px);
    background: #303a31;
}

.sue-cinema-photograph img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    max-width: none;
    object-fit: cover;
    transform:
        translate(var(--cinema-x), var(--cinema-y))
        scale(1.06);
    transition: transform 600ms cubic-bezier(.2,.7,.2,1);
}

.sue-cinema-photograph::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
        transparent 25%,
        rgba(20,25,20,.85)
    );
    pointer-events: none;
}

.sue-cinema-photograph figcaption {
    position: absolute;
    z-index: 1;
    bottom: clamp(1.5rem, 4vw, 4rem);
    left: clamp(1.5rem, 4vw, 4rem);
    right: 1.5rem;
    max-width: 22ch;
    color: #fff;
    font-family: var(--font-heading, Georgia, serif);
    font-size: clamp(1.7rem, 4vw, 4rem);
    font-weight: 400;
    line-height: 1.15;
}

.sue-cinema-content {
    min-width: 0;
}

.sue-cinema-interlude {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    min-height: 340px;
    background: #28332b;
    color: #f7f4ed;
}

.sue-cinema-interlude img {
    display: block;
    width: 100%;
    height: 100%;
    max-height: 480px;
    object-fit: cover;
}

.sue-cinema-interlude > div {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    padding: clamp(2rem, 6vw, 7rem);
}

.sue-cinema-interlude span {
    font-size: .7rem;
    letter-spacing: .2em;
    color: #d8cbb2;
}

.sue-cinema-interlude p {
    margin: 1.5rem 0 0;
    font-family: var(--font-heading, Georgia, serif);
    font-size: clamp(1.8rem, 3.5vw, 3.8rem);
    font-weight: 400;
    line-height: 1.2;
    color: inherit;
}

@media (max-width: 767px) {
    .sue-cinema-masthead {
        grid-template-columns: 1fr;
        text-align: center;
    }

    .sue-cinema-masthead span:last-child {
        display: none;
    }

    .sue-cinema-navigation {
        flex-wrap: nowrap;
        justify-content: flex-start;
        overflow-x: auto;
    }

    .sue-cinema-navigation a {
        flex: 0 0 auto;
    }

    .sue-cinema-interlude {
        grid-template-columns: 1fr;
    }

    .sue-cinema-interlude img {
        max-height: 300px;
    }

    .sue-cinema-chapter {
        scroll-margin-top: 90px;
    }
}

@media (prefers-reduced-motion: reduce) {
    .sue-cinema-photograph img {
        transform: none;
        transition: none;
    }

    .sue-cinema-navigation a {
        transition: none;
    }
}

@media print {
    .sue-cinema-progress,
    .sue-cinema-navigation {
        display: none;
    }
}
'@

        Write-Host "`n5. PREPARE HOMEPAGE INTEGRATION"

        $homePath = Join-Path $src 'pages\home\HomePage.jsx'

        $homepageSource = [IO.File]::ReadAllText($homePath)

        $oldImport = "import EditorialHome from '../../components/home/EditorialHome.jsx'"

        $newImport = "import CinematicHome from '../../components/home/CinematicHome.jsx'"

        Assert-Check (
            $homepageSource.Contains($oldImport)
        ) 'Existing editorial wrapper import located.'

        Assert-Check (
            $homepageSource.Contains('<EditorialHome')
        ) 'Existing editorial wrapper located.'

        $homepageSource = $homepageSource.Replace($oldImport, $newImport)
        $homepageSource = $homepageSource.Replace('<EditorialHome', '<CinematicHome')

        Write-Host "`n6. PREPARE HERO PHOTOGRAPHY"

        $heroPath = Join-Path $src `
            'components\home\HeroSection.jsx'

        $hero = [IO.File]::ReadAllText($heroPath)

        $imageExpression = 'const useOriginal = Boolean(source) && !imageFailed'

        Assert-Check (
            $hero.Contains($imageExpression)
        ) 'Existing hero image contract located.'

        $hero = @'
import cinematicFallbackImage from '../../assets/images/editorial/home-reading.jpg'
import './CinematicHero.css'

'@ + "`r`n" + $hero

        $hero = $hero.Replace(
            $imageExpression,
            @'
const resolvedSource = source && !imageFailed
        ? source
        : cinematicFallbackImage

    const useOriginal = true
'@
        )

        # Restrict image source replacement to HeroImage.
        $start = $hero.IndexOf('function HeroImage(')
        $end = $hero.IndexOf('function HeroAction(', $start)

        Assert-Check (
            $start -ge 0 -and $end -gt $start
        ) 'HeroImage component boundaries located.'

        $imageComponent = $hero.Substring(
            $start,
            $end - $start
        )

        Assert-Check (
            $imageComponent.Contains('src={source}')
        ) 'Original image source attribute located.'

        $imageComponent = $imageComponent.Replace(
            'src={source}',
            'src={resolvedSource}'
        )

        $hero = $hero.Substring(0, $start) +
            $imageComponent +
            $hero.Substring($end)

        $heroCss = @'
/* Scoped cinematic hero presentation. */

.sue-cinema .sue-v2-hero {
    position: relative;
    isolation: isolate;
    background: #28332b;
    color: #f7f4ed;
}

.sue-cinema .sue-v2-hero h1 {
    font-family: var(--font-heading, Georgia, serif);
    font-weight: 400;
    font-size: clamp(2.6rem, 5.8vw, 6.5rem);
    line-height: 1.06;
    letter-spacing: -.045em;
    text-wrap: balance;
}

.sue-cinema .sue-v2-hero img {
    display: block;
    object-fit: cover;
}

.sue-cinema .sue-v2-hero a {
    transition:
        background-color 220ms ease,
        color 220ms ease,
        border-color 220ms ease;
}

@media (max-width: 767px) {
    .sue-cinema .sue-v2-hero h1 {
        font-size: clamp(2.2rem, 9vw, 3.8rem);
    }
}

@media (prefers-reduced-motion: reduce) {
    .sue-cinema .sue-v2-hero a {
        transition: none;
    }
}
'@

        Write-Host "`n7. INSTALL CINEMATIC FOUNDATION"

        $files = [ordered]@{
            'components\home\CinematicHome.jsx' = $cinematicHome
            'components\home\CinematicHome.css' = $cinematicCss
            'components\home\CinematicHero.css' = $heroCss
            'components\home\HeroSection.jsx' = $hero
            'pages\home\HomePage.jsx' = $homepageSource
        }

        foreach ($entry in $files.GetEnumerator()) {
            Write-Source `
                -RelativePath $entry.Key `
                -Content $entry.Value
        }

        Write-Host "`n8. VERIFY PROTECTED SOURCE"

        foreach ($file in $baseline.files) {
            if ($files.Contains($file.path)) {
                continue
            }

            $path = Join-Path $src $file.path

            Assert-Check (
                (Get-FileHash -LiteralPath $path).Hash `
                    -eq $file.sha256
            ) "Protected: $($file.path)"
        }

        $finalFiles = @(
            Get-ChildItem -LiteralPath $src `
                -Recurse -File -Force
        )

        Assert-Check (
            $finalFiles.Count -eq 216
        ) 'Expected final inventory: 216 files.'

        Write-Host "`n9. PRODUCTION BUILD"

        Push-Location $frontend

        try {
            & node `
                '.\node_modules\vite\bin\vite.js' `
                build `
                --outDir "$output\build-validation"

            if ($LASTEXITCODE -ne 0) {
                throw 'Production build failed.'
            }

            $buildPassed = $true
        }
        finally {
            Pop-Location
        }

        Write-Host '[PASS] Production build completed.'

        Write-Host "`n10. COMMIT SOURCE MANIFEST"

        $newInventory = @(
            $finalFiles |
                Sort-Object FullName |
                ForEach-Object {
                    [PSCustomObject]@{
                        path = $_.FullName.Substring(
                            $src.Length + 1
                        )

                        sha256 = (
                            Get-FileHash `
                                -LiteralPath $_.FullName
                        ).Hash

                        bytes = $_.Length
                    }
                }
        )

        $newManifest = Join-Path $output `
            '42.2-source-integrity-manifest.json'

        $manifestData = [ordered]@{
            project = 'SUE'
            step = '42.2'
            committed = $true
            buildPassed = $true
            browserApproved = $false
            createdAt = (Get-Date).ToString('o')
            fileCount = $newInventory.Count
            files = $newInventory
        }

        [IO.File]::WriteAllText(
            $newManifest,
            ($manifestData | ConvertTo-Json -Depth 8),
            $utf8
        )

        $committed = $true

        Write-Host "Manifest: $newManifest"

        Write-Host "Manifest SHA256: $(
            (Get-FileHash -LiteralPath $newManifest).Hash
        )"
    }
    catch {
        Write-Host "`n[FAIL] $($_.Exception.Message)" `
            -ForegroundColor Red

        Write-Host "`nROLLBACK"

        foreach ($relative in $attempted) {
            try {
                $destination = Join-Path $src $relative

                if ($originals[$relative]) {
                    $original = Join-Path `
                        "$backup\src" $relative

                    Copy-Item -LiteralPath $original `
                        -Destination $destination -Force

                    if (
                        (Get-FileHash -LiteralPath $original).Hash `
                        -ne
                        (Get-FileHash -LiteralPath $destination).Hash
                    ) {
                        throw 'Restored hash mismatch.'
                    }
                }
                elseif (Test-Path -LiteralPath $destination) {
                    Remove-Item -LiteralPath $destination -Force
                }

                $atomicBackup = "$destination.$stamp.atomic-backup"

                if (Test-Path -LiteralPath $atomicBackup) {
                    Remove-Item -LiteralPath $atomicBackup -Force
                }

                Write-Host "[RESTORED] $relative"
            }
            catch {
                $rollbackFailures++

                Write-Host "[ROLLBACK FAIL] $relative"
            }
        }
    }
    finally {
        Write-Host "`n$('=' * 76)"
        Write-Host "Committed: $committed"
        Write-Host "Build passed: $buildPassed"
        Write-Host "Rollback failures: $rollbackFailures"
        Write-Host 'Browser visual approval: Pending'
        Write-Host 'Backend, admin and database: untouched.'
        Write-Host "Backup: $backup"
        Write-Host "Report: $report"

        if ($committed) {
            Write-Host 'STEP 42.2: PASSED' `
                -ForegroundColor Green
        }
        else {
            Write-Host 'STEP 42.2: FAILED' `
                -ForegroundColor Red
        }

        Write-Host ('=' * 76)

        Stop-Transcript | Out-Null

        Start-Process -FilePath 'notepad.exe' `
            -ArgumentList "`"$report`""
    }
}