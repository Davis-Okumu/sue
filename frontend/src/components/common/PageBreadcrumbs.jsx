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