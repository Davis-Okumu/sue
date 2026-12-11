import { estimateReadingTime } from './blog.utils.js'
import { validImageUrl } from './blog.validation.js'
import './ArticlePreview.css'

export default function ArticlePreview({ article }) {
    const readingTime = article.readingTimeMinutes ||
        estimateReadingTime(article.content)

    const tags = Array.isArray(article.tags)
        ? article.tags
        : String(article.tags ?? '').split('\n').filter(Boolean)

    return (
        <article className="blog-preview">
            <span className="blog-preview-eyebrow">Article preview</span>

            <h2>{article.title || 'Untitled article'}</h2>

            <p className="blog-preview-meta">
                {article.author || 'Author not specified'}
                {' | '}
                {readingTime || 0} min read
            </p>

            {article.imageUrl && validImageUrl(article.imageUrl) && (
                <img
                    src={article.imageUrl}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                />
            )}

            {article.excerpt && (
                <p className="blog-preview-excerpt">{article.excerpt}</p>
            )}

            <div className="blog-preview-content">
                {article.content || 'Article content will appear here.'}
            </div>

            {tags.length > 0 && (
                <div className="blog-preview-tags">
                    {tags.map((tag, index) => (
                        <span key={`${tag}-${index}`}>{tag}</span>
                    ))}
                </div>
            )}
        </article>
    )
}