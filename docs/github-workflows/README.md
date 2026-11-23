# GitHub Actions 模板

保留上游四份工作流作为参考，使用 `.yml.example` 后缀，不会触发自动构建、发布或部署。首次上传所用的 GitHub 凭据不含 `workflow` 权限，因此没有上传到 `.github/workflows`。

如需启用，请使用有工作流写入权限的凭据，或在 GitHub 网页中创建 `.github/workflows` 目录，并将需要的模板复制进去、去掉 `.example` 后缀。

- `ci.yml.example`：类型检查、代码检查与单元测试，可优先启用。
- 其余模板用于上游镜像和发布流程。启用前修改其中的 Docker Hub 目标、镜像名及发布说明，确认指向自己的仓库，并按需配置 Secrets。

本次上传已在本机完成类型检查、代码检查和 689 项测试。当前线上服务仍使用原有本机部署方式。
