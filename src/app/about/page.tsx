'use client';

import { Header } from '@/components/header';
import { SiteFooter } from '@/components/site-footer';

export default function AboutPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-10 space-y-8">
        <section>
          <h1 className="text-2xl font-semibold text-content mb-3">关于歪歪TV</h1>
          <p className="text-sm text-muted leading-relaxed">
            歪歪TV 是基于 LibreTV 定制的私人放映厅。输入片名，即可在多个点播源中寻找好故事。
            网站不存储视频，播放内容来自第三方公开接口，其中可能包含片源广告。
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-content mb-2.5">快捷键</h2>
          <ul className="text-sm text-muted space-y-1.5 list-disc list-inside">
            <li><code className="text-accent">空格</code> 播放 / 暂停</li>
            <li><code className="text-accent">←</code> / <code className="text-accent">→</code> 快退 / 快进 5 秒</li>
            <li><code className="text-accent">↑</code> / <code className="text-accent">↓</code> 音量调节</li>
            <li><code className="text-accent">F</code> 切换全屏</li>
            <li><code className="text-accent">Alt + ←/→</code> 上一集 / 下一集</li>
            <li>移动端长按视频可 3 倍速播放</li>
          </ul>
        </section>

        <section>
          <h2 className="text-base font-semibold text-content mb-2.5">本实例定制</h2>
          <p className="text-sm text-muted leading-relaxed">
            本实例增加了手动画面广告遮挡，可在播放器左上角框选、模糊或遮住广告区域，按片源保存在当前浏览器中。
            这是局部显示处理，不能恢复被广告覆盖的原始画面，也不会改写视频文件。
          </p>
          <a className="mt-3 inline-block text-sm text-accent underline" href="/custom-source.zip" download>
            下载本实例修改后的源码（AGPL-3.0）
          </a>
        </section>

        <section>
          <h2 className="text-base font-semibold text-content mb-2.5">隐私与数据</h2>
          <p className="text-sm text-muted leading-relaxed">
            观看进度及个人历史保存在本设备浏览器中（IndexedDB）。本站另记录使用统计：搜索词、实际起播的影片、集数、片源、时间与访问 IP，
            同时记录搜索结果状态，帮助站长发现缺少的片源。统计仅站长在部署电脑上通过独立密码查看，最多保留 30 天或最近 5000 条，不保存设备标识或用户账户身份。IP 是网络出口地址，不代表具体个人。
            搜索请求由服务器转发；直连播放时，第三方视频服务会接收到播放请求。
          </p>
        </section>

        <section>
          <h2 className="text-base font-semibold text-content mb-2.5">免责声明</h2>
          <p className="text-sm text-faint leading-relaxed">
            本项目不存储、不制作任何视频内容，仅提供第三方公开接口的聚合与播放能力。
            请尊重版权，所有内容的合法性由对应数据源负责。
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
