import { NavLink } from 'react-router'
import { motion } from 'framer-motion'
import { twMerge } from 'tailwind-merge'
import { useTransitionNavigate } from '../../context/TransitionContext'

export function NavigationList({
  to,
  children,
  className = '',
  end = false,
}) {
  const transitionNavigate = useTransitionNavigate()

  return (
    <NavLink
      to={to}
      end={end}
      onClick={(e) => {
        e.preventDefault() // cegah navigate instan
        transitionNavigate(to)
      }}
      className={({ isActive }) =>
        twMerge(`relative flex h-11 w-full items-center justify-between self-stretch rounded-xl px-4 py-3 text-th-grey transition-colors duration-200`, isActive && `text-th-blue`, className)
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <>
              <motion.span
                layoutId="nav-active-bg"
                transition={{ type: 'tween'}}
                className="absolute inset-0 rounded-xl bg-th-blue/20"
              />
              <motion.span
                layoutId="nav-active-indicator"
                transition={{ type: 'tween'}}
                className="absolute left-0 top-3 h-5 w-1 rounded-r-full bg-th-blue"
              />
            </>
          )}
          {typeof children === 'function' ? children({ isActive }) : children}
        </>
      )}
    </NavLink>
  )
}