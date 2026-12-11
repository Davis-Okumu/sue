import {
    BookOpen,
    ChevronLeft,
    ChevronRight,
    X,
} from 'lucide-react'

import { NavLink } from 'react-router-dom'

import {
    NAVIGATION_GROUPS,
} from '../config/navigation.config.js'

import './Sidebar.css'

export default function Sidebar({
    collapsed = false,
    mobile = false,
    onCollapse,
    onNavigate,
    onClose,
}) {
    return (
        <aside
            id="admin-sidebar"
            className={[
                'admin-sidebar',
                collapsed && !mobile
                    ? 'admin-sidebar-collapsed'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            <div className="sidebar-brand">
                <NavLink
                    to="/"
                    onClick={onNavigate}
                    className="sidebar-brand-link"
                    aria-label="SUE dashboard"
                >
                    <span className="sidebar-brand-icon">
                        <BookOpen size={24} />
                    </span>

                    <span className="sidebar-brand-copy">
                        <strong>SUE</strong>
                        <small>Administration</small>
                    </span>
                </NavLink>

                {mobile && (
                    <button
                        type="button"
                        className="sidebar-icon-button"
                        aria-label="Close navigation"
                        onClick={onClose}
                    >
                        <X size={21} />
                    </button>
                )}
            </div>

            <nav
                className="sidebar-navigation"
                aria-label="Administration navigation"
            >
                {NAVIGATION_GROUPS.map((group) => (
                    <section
                        key={group.id}
                        className="sidebar-group"
                    >
                        <h2 className="sidebar-group-label">
                            {group.label}
                        </h2>

                        {group.items.map((item) => {
                            const Icon = item.icon

                            return (
                                <NavLink
                                    key={item.id}
                                    to={item.path}
                                    end={item.path === '/'}
                                    onClick={onNavigate}
                                    title={
                                        collapsed && !mobile
                                            ? item.label
                                            : undefined
                                    }
                                    aria-label={item.label}
                                    className={({ isActive }) =>
                                        `sidebar-link ${
                                            isActive
                                                ? 'sidebar-link-active'
                                                : ''
                                        }`
                                    }
                                >
                                    {Icon && (
                                        <Icon
                                            size={19}
                                            aria-hidden="true"
                                        />
                                    )}

                                    <span className="sidebar-link-label">
                                        {item.label}
                                    </span>
                                </NavLink>
                            )
                        })}
                    </section>
                ))}
            </nav>

            {!mobile && (
                <div className="sidebar-footer">
                    <button
                        type="button"
                        className="sidebar-collapse"
                        onClick={onCollapse}
                        aria-label={
                            collapsed
                                ? 'Expand sidebar'
                                : 'Collapse sidebar'
                        }
                        aria-expanded={!collapsed}
                    >
                        {collapsed
                            ? <ChevronRight size={19} />
                            : <ChevronLeft size={19} />}

                        <span className="sidebar-link-label">
                            Collapse sidebar
                        </span>
                    </button>
                </div>
            )}
        </aside>
    )
}
