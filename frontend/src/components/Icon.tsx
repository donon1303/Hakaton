const shapes = {
  'down': <><path d="m5 9 7 7 7-7"/></>,
  'search': <><circle cx="10.7" cy="10.6" r="7.4"/><path d="m16.3 16.4 5 5"/></>,
  'bell': <><path d="M4 17.6c1.4-1.5 2-2.7 2-7a6 6 0 0 1 12 0c0 4.3.6 5.5 2 7l.2.8H3.8zM9.8 21a2.7 2.7 0 0 0 4.4 0M11 3.8a1 1 0 0 1 2 0"/></>,
  'home': <><path d="M2.3 10.8 12 2.7l9.7 8.1M4.5 9.7v10.2a1 1 0 0 0 1 1h4.4v-7h4.2v7h4.4a1 1 0 0 0 1-1V9.7"/></>,
  'square-check': <><rect x="2.7" y="2.7" width="18.6" height="18.6" rx="3.2"/><path d="m7 12.2 3.2 3.2 6.6-6.7"/></>,
  'layers': <><path d="m2 7.2 10-5 10 5-10 5zM2 12l10 5 10-5M2 16.8l10 5 10-5"/></>,
  'people': <><circle cx="9.2" cy="7.2" r="3.5"/><path d="M1.8 20v-1.4c0-3.5 3.1-5.3 7.4-5.3s7.4 1.8 7.4 5.3V20M16.3 4.7a3.2 3.2 0 0 1 0 6.2M18.6 13.7c2.3.9 3.4 2.4 3.4 4.7v1.1"/></>,
  'sparks': <><path d="M12.8 4.8c.8 4.6 3 6.8 7.2 7.8-4.2.9-6.4 3.3-7.2 7.9-.9-4.6-3.1-7-7.4-7.9 4.3-1 6.5-3.2 7.4-7.8Z"/><path d="M4.3 1.8c.3 2.1 1.2 3 3.1 3.5-1.9.4-2.8 1.4-3.1 3.5-.4-2.1-1.3-3.1-3.2-3.5 1.9-.5 2.8-1.4 3.2-3.5Z" fill="currentColor" stroke="none"/><path d="M21.3 2.4v3m-1.5-1.5h3" strokeWidth="1.2"/></>,
  'code': <><path d="m7.2 6.4-5 5.6 5 5.6M16.8 6.4l5 5.6-5 5.6M14.5 3.5l-5 17"/></>,
  'check': <><path d="m3.5 12.2 5.7 5.6L20.8 6.2"/></>,
  'arrow': <><path d="M3.2 12h16.9M14 5.8l6.4 6.2-6.4 6.2"/></>,
  'paperclip': <path d="m8.5 13.7 5.3-5.3a2 2 0 0 1 2.8 2.8l-6.9 6.9a3.5 3.5 0 0 1-5-5l7.7-7.7a4.8 4.8 0 0 1 6.8 6.8l-7.1 7.1"/>,
  'panel-right': <><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M14 4v16"/></>,
  'square-pen': <><path d="M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/><path d="m9 15 .6-3.6 7.5-7.5a2 2 0 0 1 2.8 2.8l-7.5 7.5Z"/></>,
  'document': <path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7M8 14h8m-8 3h6"/>,
  'folder': <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>,
  'target': <><circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="4"/><path d="m11 13 8-8m-2 0h2v2"/></>,
  'calendar': <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2"/></>,
  'warning': <><path d="m10.4 4.9-8 13.5a1.6 1.6 0 0 0 1.4 2.4h16.4a1.6 1.6 0 0 0 1.4-2.4l-8-13.5a1.8 1.8 0 0 0-3.2 0Z"/><path d="M12 10v4m0 3v.3"/></>,
  'copy': <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
  'pen': <path d="m4 20 1-5L16.5 3.5l4 4L9 19zM14.5 5.5l4 4"/>,
  'trash': <path d="M3.5 6h17M9 6V3.5h6V6M5.5 6l1 13a1.6 1.6 0 0 0 1.6 1.5h7.8a1.6 1.6 0 0 0 1.6-1.5l1-13M10 10v6.5m4-6.5v6.5"/>,
  'external': <><path d="M5 19 18 6M8.5 6H18v9.5"/></>,
};

export type IconName = keyof typeof shapes;
export function Icon({ name }: { name: IconName }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{shapes[name]}</svg>;
}
