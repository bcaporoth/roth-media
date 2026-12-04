// Small drawn symbols for tab names (2026-12-04, Brandon: "place small
// symbols next to the name of the section so I can visually see things a bit
// better", then "add the pictures here as well" for the Command Center's top
// tabs). Thin lines in the tab's own colour, never emoji. One set, so the
// same word gets the same symbol everywhere.
const ICONS = {
  image: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="8.5" cy="10" r="1.5" /><path d="M21 16l-5-5-8 8" /></>,
  person: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c1-3.5 3.6-5.5 7-5.5s6 2 7 5.500" /></>,
  camera: <><rect x="3" y="7" width="12" height="10" rx="2" /><path d="M15 10.5l6-3v9l-6-3z" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  inbox: <><path d="M4 13l2.500-7h11L20 13v5a1 1 0 01-1 1H5a1 1 0 01-1-1z" /><path d="M4 13h4.500l1 2.500h5l1-2.500H20" /></>,
  sun: <><circle cx="12" cy="12" r="3.5" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M5.600 18.400L7 17M17 7l1.400-1.400" /></>,
  dollar: <><circle cx="12" cy="12" r="9" /><path d="M14.600 9.300c-.5-.8-1.400-1.300-2.600-1.300-1.500 0-2.600.8-2.600 2s1 1.700 2.600 2 2.600.8 2.600 2-1.100 2-2.600 2c-1.200 0-2.100-.5-2.600-1.300M12 6.200v11.600" /></>,
  dots: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>,
  page: <><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /><path d="M10 12h5M10 16h5" /></>,
  pencil: <><path d="M4 20l1-4L16.500 4.500a2.100 2.100 0 013 3L8 19z" /><path d="M14.500 6.500l3 3" /></>,
  sliders: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>,
};

export default function LineIcon({ name, size = 17, className = "" }) {
  if (!ICONS[name]) return null;
  return (
    <svg className={("line-icon " + className).trim()} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}
