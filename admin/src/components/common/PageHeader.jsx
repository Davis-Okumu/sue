import './PageHeader.css'

export default function PageHeader({
    title,
    description,
    actions,
    eyebrow,
}) {
    return (
        <div className="sue-page-header">
            <div className="sue-page-heading">
                {eyebrow && (
                    <span className="sue-page-eyebrow">
                        {eyebrow}
                    </span>
                )}

                <h1>{title}</h1>

                {description && <p>{description}</p>}
            </div>

            {actions && (
                <div className="sue-page-actions">
                    {actions}
                </div>
            )}
        </div>
    )
}
