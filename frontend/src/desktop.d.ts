interface Window {
  teamLeadDesktop?: {
    setScale: (scale: number) => void;
    openProjectRepository: () => Promise<boolean>;
    supportsNotifications: () => Promise<boolean>;
    showNotification: (title: string, body: string) => void;
  };
}
