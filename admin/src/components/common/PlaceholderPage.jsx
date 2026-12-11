import { useEffect } from 'react'

import {
    Construction,
    AlertCircle,
    ArrowLeft,
} from 'lucide-react'

import { Link } from 'react-router-dom'

import PageHeader from './PageHeader.jsx'

import './PlaceholderPage.css'

export default function PlaceholderPage({
    title = 'Dashboard',
    description,
    notFound = false,
}) {
    useEffect(() => {
        document.title = `${title} | SUE Administration`
    }, [title])

    return (
        <div className="sue-placeholder-page">
            <PageHeader
                title={title}
                description={description}
            />

            <section className="sue-placeholder-card">
                <div className="sue-placeholder-icon">
                    {notFound
                        ? <AlertCircle size={30} />
                        : <Construction size={30} />}
                </div>

                <h2>
                    {notFound
                        ? 'Page not found'
                        : 'Implementation pending'}
                </h2>

                <p>
                    {notFound
                        ? 'The requested administration page does not exist.'
                        : 'This business management interface will be connected in an upcoming development step.'}
                </p>

                {title !== 'Dashboard' && (
                    <Link
                        to="/"
                        className="sue-placeholder-back"
                    >
                        <ArrowLeft size={16} />
                        Back to dashboard
                    </Link>
                )}
            </section>
        </div>
    )
}
