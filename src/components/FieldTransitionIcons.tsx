interface IconProps {
  className?: string;
}

export function BeneficiariesInScopeIcon({ className = 'w-11 h-11' }: IconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="30" fill="#CBE5FF" />
      {/* Left silhouette */}
      <circle
        cx="19.5"
        cy="25"
        r="5.2"
        fill="#6ABAF7"
        stroke="#0A2242"
        strokeWidth="2.6"
      />
      <path
        d="M11.5 41.5C11.5 35.8 14.9 32.8 19.5 32.8C22 32.8 24.1 33.7 25.5 35.3"
        fill="#6ABAF7"
      />
      <path
        d="M24.2 41.5H12.2C11.6 41.5 11.2 41 11.3 40.4C11.8 35.5 15.1 32.8 19.5 32.8C22 32.8 24 33.7 25.3 35.2"
        stroke="#0A2242"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right silhouette */}
      <circle
        cx="44.5"
        cy="25"
        r="5.2"
        fill="#6ABAF7"
        stroke="#0A2242"
        strokeWidth="2.6"
      />
      <path
        d="M39.8 41.5H51.8C52.4 41.5 52.8 41 52.7 40.4C52.2 35.5 48.9 32.8 44.5 32.8C42 32.8 40 33.7 38.7 35.2"
        fill="#6ABAF7"
      />
      <path
        d="M39.8 41.5H51.8C52.4 41.5 52.8 41 52.7 40.4C52.2 35.5 48.9 32.8 44.5 32.8C42 32.8 40 33.7 38.7 35.2"
        stroke="#0A2242"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Center foreground person */}
      <circle
        cx="32"
        cy="23.5"
        r="7"
        fill="#0A8BF2"
        stroke="#0A2242"
        strokeWidth="2.8"
      />
      <path
        d="M20.8 45.8C20.2 45.8 19.8 45.3 19.9 44.7C20.6 37.8 25.4 33.8 32 33.8C38.6 33.8 43.4 37.8 44.1 44.7C44.2 45.3 43.8 45.8 43.2 45.8H20.8Z"
        fill="#0A8BF2"
        stroke="#0A2242"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CrossProgramRetentionIcon({ className = 'w-11 h-11' }: IconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="30" fill="#CDF3D4" />
      {/* Top circular arrow */}
      <path
        d="M15.8 38.2C14.3 34.4 14.2 29.9 15.8 25.7C19.2 16.8 29.3 12.3 38.2 15.7C40.5 16.6 42.4 17.9 44 19.5"
        stroke="#0B2B17"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M44.6 14.3L44.7 20.1L38.9 20.2"
        stroke="#0B2B17"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Bottom circular arrow */}
      <path
        d="M48.2 25.8C49.7 29.6 49.8 34.1 48.2 38.3C44.8 47.2 34.7 51.7 25.8 48.3C23.5 47.4 21.6 46.1 20 44.5"
        stroke="#0B2B17"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M19.4 49.7L19.3 43.9L25.1 43.8"
        stroke="#0B2B17"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Inner green person */}
      <circle
        cx="32"
        cy="25.5"
        r="5.2"
        fill="#5AC949"
        stroke="#0B2B17"
        strokeWidth="2.6"
      />
      <path
        d="M23.8 40.5C23.8 35.6 27.1 33 32 33C36.9 33 40.2 35.6 40.2 40.5H23.8Z"
        fill="#5AC949"
        stroke="#0B2B17"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TransitionsEnrolledIcon({ className = 'w-11 h-11' }: IconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="30" fill="#DDD4FF" />
      {/* Person on left */}
      <circle
        cx="25.5"
        cy="24.5"
        r="6.5"
        fill="#8E75ED"
        stroke="#180E4A"
        strokeWidth="2.8"
      />
      <path
        d="M15.8 44.5C15.2 44.5 14.8 44 14.9 43.4C15.5 37.1 19.9 33.4 25.5 33.4C31.1 33.4 35.5 37.1 36.1 43.4C36.2 44 35.8 44.5 35.2 44.5H15.8Z"
        fill="#8E75ED"
        stroke="#180E4A"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Transition arrow right */}
      <path
        d="M36 32H49.5"
        stroke="#2B279A"
        strokeWidth="3.8"
        strokeLinecap="round"
      />
      <path
        d="M44 26L50.5 32L44 38"
        stroke="#2B279A"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PendingReviewsIcon({ className = 'w-11 h-11' }: IconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="30" fill="#FBE4BD" />
      {/* Document body */}
      <path
        d="M34 45.5H20.5C18.8 45.5 17.5 44.2 17.5 42.5V19.5C17.5 17.8 18.8 16.5 20.5 16.5H35.5L43 24V29"
        stroke="#451500"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M35.5 16.5V22.5C35.5 23.3 36.2 24 37 24H43L35.5 16.5Z"
        fill="#451500"
      />
      {/* Document lines */}
      <path
        d="M23.5 24.5H32.5"
        stroke="#451500"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M23.5 30.5H32.5"
        stroke="#451500"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M23.5 36.5H29.5"
        stroke="#451500"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Clock badge */}
      <circle cx="41.5" cy="40.5" r="10.2" fill="#CF4300" stroke="#FBE4BD" strokeWidth="1.5" />
      <path
        d="M41.5 35.5V40.5H45.2"
        stroke="#FFF5E4"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
