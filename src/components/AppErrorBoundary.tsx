import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

/**
 * مرز خطای سراسری.
 *
 * یک خطای رندر یا lifecycle در هر نقطهٔ درخت React را می‌گیرد و به‌جای صفحهٔ
 * سفید یک صفحهٔ فارسی و خوانا نشان می‌دهد. متن خام خطا هرگز به کاربر نشان داده
 * نمی‌شود؛ فقط در کنسول با componentStack برای اشکال‌زدایی ثبت می‌شود.
 *
 * نکته: این مرز فقط خطاهای رندر و lifecycle را می‌گیرد. خطاهای async (مثل
 * promise rejected در event handlerها) را نمی‌گیرد؛ آن‌ها باید در جای خود مدیریت
 * شوند.
 */
export class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  override state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // فقط لاگ کنسول؛ متن خطا به کاربر نشان داده نمی‌شود و به هیچ سرویسی نشت نمی‌کند
    console.error('AppErrorBoundary caught error:', error, info.componentStack);
  }

  private reset = (): void => {
    this.setState({ hasError: false });
  };

  private goHome = (): void => {
    try {
      window.location.assign(window.location.origin + window.location.pathname);
    } catch {
      window.location.reload();
    }
  };

  override render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <main
        dir="rtl"
        lang="fa"
        role="alert"
        aria-live="assertive"
        className="min-h-screen bg-slate-950 px-4 py-8 text-slate-100"
      >
        <div className="mx-auto flex max-w-md flex-col gap-4 rounded-xl border border-slate-800 bg-slate-900 p-6 text-right">
          <h1 className="text-lg font-bold">مشکلی پیش آمد</h1>
          <p className="text-base leading-7 text-slate-300">
            صفحه به‌درستی باز نشد. یک‌بار دوباره تلاش کنید. اگر تکرار شد، برنامه را
            ببندید و از تلگرام دوباره باز کنید.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <button
              type="button"
              onClick={this.reset}
              className="min-h-[44px] rounded-xl bg-[var(--brand)] px-4 py-2 text-base font-bold text-[var(--brand-ink)] transition-colors hover:bg-[var(--brand-hover)]"
            >
              تلاش دوباره
            </button>
            <button
              type="button"
              onClick={this.goHome}
              className="min-h-[44px] rounded-xl border border-slate-700 px-4 py-2 text-base font-bold text-slate-100 transition-colors hover:bg-slate-800"
            >
              بازگشت به امروز
            </button>
          </div>
        </div>
      </main>
    );
  }
}

export default AppErrorBoundary;
