//! Native Windows task dialog.

use std::{
    cell::RefCell,
    sync::mpsc::{self, Receiver, Sender},
    thread,
};

use windows::{
    Win32::{
        Foundation::{HWND, LPARAM, S_FALSE, S_OK, WPARAM},
        UI::{
            Controls::{
                TASKDIALOG_BUTTON, TASKDIALOG_COMMON_BUTTON_FLAGS, TASKDIALOG_FLAGS,
                TASKDIALOG_MESSAGES, TASKDIALOG_NOTIFICATIONS, TASKDIALOGCONFIG,
                TASKDIALOGCONFIG_0, TD_ERROR_ICON, TD_INFORMATION_ICON, TD_SHIELD_ICON,
                TDCBF_CANCEL_BUTTON, TDCBF_CLOSE_BUTTON, TDE_CONTENT,
                TDF_ALLOW_DIALOG_CANCELLATION, TDF_CALLBACK_TIMER, TDF_CAN_BE_MINIMIZED,
                TDF_SHOW_MARQUEE_PROGRESS_BAR, TDF_SHOW_PROGRESS_BAR, TDM_NAVIGATE_PAGE,
                TDM_SET_ELEMENT_TEXT, TDM_SET_PROGRESS_BAR_MARQUEE, TDM_SET_PROGRESS_BAR_POS,
                TDN_BUTTON_CLICKED, TDN_CREATED, TDN_TIMER, TaskDialogIndirect,
            },
            WindowsAndMessaging::SendMessageW,
        },
    },
    core::{HRESULT, HSTRING, PCWSTR, Result, w},
};

use crate::session::{COLLECTED, NOTICE, Session};

const AGREE: usize = 100;
/// Width in dialog units.
const WIDTH: u32 = 240;
const AGREE_BUTTONS: [TASKDIALOG_BUTTON; 1] = [TASKDIALOG_BUTTON {
    nButtonID: AGREE as i32,
    pszButtonText: w!("Agree and scan"),
}];

/// Outcome of work performed outside the thread that owns the window.
enum Event {
    Opened(Session),
    Advanced(u64),
    Scanned,
    Sent,
    Failed(anyhow::Error),
}

struct Dialog {
    sender: Sender<Event>,
    events: Receiver<Event>,
    session: RefCell<Option<Session>>,
}

impl Dialog {
    fn handle(&self, window: HWND, event: Event) {
        match event {
            Event::Opened(session) => {
                let page = Page::consent(&session);
                self.session.replace(Some(session));
                self.navigate(window, &page);
            }
            Event::Advanced(percentage) => {
                send(
                    window,
                    TDM_SET_PROGRESS_BAR_POS,
                    percentage as usize,
                    LPARAM(0),
                );
            }
            Event::Scanned => {
                let text = HSTRING::from("Sending the report...");
                send(
                    window,
                    TDM_SET_ELEMENT_TEXT,
                    TDE_CONTENT.0 as usize,
                    LPARAM(text.as_ptr() as isize),
                );
            }
            Event::Sent => self.navigate(window, &Page::finished()),
            Event::Failed(error) => self.navigate(window, &Page::failed(&error)),
        }
    }

    fn scan(&self, window: HWND) {
        let Some(session) = self.session.take() else {
            return;
        };
        self.navigate(window, &Page::scanning());
        let sender = self.sender.clone();
        self.spawn(move || {
            let advance = |percentage| {
                let _ = sender.send(Event::Advanced(percentage));
            };
            let submission = session.scan(advance)?;
            let _ = sender.send(Event::Scanned);
            submission.send()?;
            Ok(Event::Sent)
        });
    }

    /// Runs the operation on another thread and delivers its outcome to the window.
    fn spawn(&self, operation: impl FnOnce() -> anyhow::Result<Event> + Send + 'static) {
        let sender = self.sender.clone();
        thread::spawn(move || {
            // Delivery fails only after the window was closed.
            let _ = sender.send(operation().unwrap_or_else(Event::Failed));
        });
    }

    fn navigate(&self, window: HWND, page: &Page) {
        let configuration = page.configuration(self);
        send(
            window,
            TDM_NAVIGATE_PAGE,
            0,
            LPARAM(&raw const configuration as isize),
        );
    }
}

/// Content of the window at one step.
struct Page {
    heading: HSTRING,
    content: HSTRING,
    footer: HSTRING,
    icon: PCWSTR,
    indicator: TASKDIALOG_FLAGS,
    buttons: &'static [TASKDIALOG_BUTTON],
    dismissal: TASKDIALOG_COMMON_BUTTON_FLAGS,
}

impl Page {
    fn connecting() -> Self {
        Self {
            indicator: TDF_SHOW_MARQUEE_PROGRESS_BAR,
            ..Self::new("Connecting", "Looking up your session...")
        }
    }

    fn consent(session: &Session) -> Self {
        let requester = session.invitation.requester();
        let items = COLLECTED.map(|item| format!("•  {item}")).join("\n");
        Self {
            footer: NOTICE.into(),
            buttons: &AGREE_BUTTONS,
            ..Self::new(
                &format!("{requester} requested a scan"),
                &format!("The scan collects and sends to {requester}:\n\n{items}"),
            )
        }
    }

    fn scanning() -> Self {
        Self {
            indicator: TDF_SHOW_PROGRESS_BAR,
            ..Self::new("Scanning", "Keep this window open until the scan finishes.")
        }
    }

    fn finished() -> Self {
        Self {
            icon: TD_INFORMATION_ICON,
            dismissal: TDCBF_CLOSE_BUTTON,
            ..Self::new(
                "Report sent",
                "The scan is finished. You can close this window.",
            )
        }
    }

    fn failed(error: &anyhow::Error) -> Self {
        Self {
            icon: TD_ERROR_ICON,
            dismissal: TDCBF_CLOSE_BUTTON,
            ..Self::new("The scan was not completed", &format!("{error}."))
        }
    }

    fn new(heading: &str, content: &str) -> Self {
        Self {
            heading: heading.into(),
            content: content.into(),
            footer: HSTRING::new(),
            icon: TD_SHIELD_ICON,
            indicator: TASKDIALOG_FLAGS(0),
            buttons: &[],
            dismissal: TDCBF_CANCEL_BUTTON,
        }
    }

    /// Borrows the page and the dialog through pointers, so both must outlive its use.
    fn configuration(&self, dialog: &Dialog) -> TASKDIALOGCONFIG {
        TASKDIALOGCONFIG {
            cbSize: size_of::<TASKDIALOGCONFIG>() as u32,
            dwFlags: TDF_ALLOW_DIALOG_CANCELLATION
                | TDF_CALLBACK_TIMER
                | TDF_CAN_BE_MINIMIZED
                | self.indicator,
            dwCommonButtons: self.dismissal,
            pszWindowTitle: w!("Ghost Anticheat"),
            Anonymous1: TASKDIALOGCONFIG_0 {
                pszMainIcon: self.icon,
            },
            pszMainInstruction: PCWSTR(self.heading.as_ptr()),
            pszContent: PCWSTR(self.content.as_ptr()),
            cButtons: self.buttons.len() as u32,
            pButtons: self.buttons.as_ptr(),
            pszFooter: if self.footer.is_empty() {
                PCWSTR::null()
            } else {
                PCWSTR(self.footer.as_ptr())
            },
            pfCallback: Some(respond),
            lpCallbackData: dialog as *const Dialog as isize,
            cxWidth: WIDTH,
            ..Default::default()
        }
    }
}

/// Shows the window until the player closes it.
pub fn run(code: &str) -> Result<()> {
    let (sender, events) = mpsc::channel();
    let dialog = Dialog {
        sender,
        events,
        session: RefCell::default(),
    };
    let code = code.to_owned();
    dialog.spawn(move || Session::open(code).map(Event::Opened));

    let page = Page::connecting();
    let configuration = page.configuration(&dialog);
    // SAFETY: the page and the dialog outlive the call, which returns once the window is closed.
    unsafe { TaskDialogIndirect(&configuration, None, None, None) }
}

unsafe extern "system" fn respond(
    window: HWND,
    notification: TASKDIALOG_NOTIFICATIONS,
    argument: WPARAM,
    _: LPARAM,
    data: isize,
) -> HRESULT {
    // SAFETY: every page passes the dialog in `run`, which outlives the window.
    let dialog = unsafe { &*(data as *const Dialog) };
    match notification {
        TDN_CREATED => send(window, TDM_SET_PROGRESS_BAR_MARQUEE, 1, LPARAM(0)),
        TDN_TIMER => {
            for event in dialog.events.try_iter() {
                dialog.handle(window, event);
            }
        }
        TDN_BUTTON_CLICKED if argument.0 == AGREE => {
            dialog.scan(window);
            return S_FALSE;
        }
        _ => {}
    }
    S_OK
}

fn send(window: HWND, message: TASKDIALOG_MESSAGES, argument: usize, data: LPARAM) {
    // SAFETY: the window belongs to this thread, and pointers in `data` outlive the synchronous call.
    unsafe { SendMessageW(window, message.0 as u32, Some(WPARAM(argument)), Some(data)) };
}
