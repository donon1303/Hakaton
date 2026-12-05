import { contextBridge, ipcRenderer, webFrame } from 'electron';

contextBridge.exposeInMainWorld('teamLeadDesktop', {
  setScale(scale: number) {
    if ([.8, .9, 1, 1.1, 1.25].includes(scale) && webFrame.getZoomFactor() !== scale) webFrame.setZoomFactor(scale);
  },
  openProjectRepository: () => ipcRenderer.invoke('teamlead:repository'),
  supportsNotifications: () => ipcRenderer.invoke('teamlead:notification-support'),
  showNotification: (title: string, body: string) => ipcRenderer.send('teamlead:notify', title, body)
});
