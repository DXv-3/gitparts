# gitparts

**gitparts picker** lets you choose files from a public GitHub repository, put them in the order you want, and package them into one bundle that fits a token budget. The bundle includes links back to each file in the repository.

## Open it

- **Use the live picker:** [gitparts picker](https://gitparts.is-a.dev/picker.html)
- **From a copy of this repository:** open `index.html` in a browser and click **Open the picker**, or open `picker.html` directly. You need an internet connection because the picker loads public repository files from GitHub.

There is no install, build step, account, or server to run. The picker works in your browser and is for public repositories.

## Use the picker

1. In **GitHub repository**, enter a repository as `owner/repo` or paste its GitHub URL. For a first try, click one of the example repository buttons; otherwise, click **Load files →**.
2. Find files in the list on the left. Use the path filter if needed, then click **+** beside each file you want. The first click to get your own repository going is **Load files →**.
3. Arrange the picked files on the right by dragging them, or use **↑** and **↓**. Use **×** to remove a file. Import suggestions may appear; add only the suggestions you want.
4. Set the token budget with the slider or number field. The count is an estimate based on about four characters per token. If the bundle is over budget, remove files or raise the budget before copying or downloading.
5. Click **Preview** to check the bundle. Click **Copy bundle** to copy it, or **Download .md** to save it as a Markdown file.

The exported bundle contains only the files you picked, in the order shown. Each file has a link to its source in GitHub. Selecting files is manual; import suggestions are only hints and are never added automatically.

## What to know

The picker uses GitHub's public API and raw file service without signing in. Unauthenticated GitHub requests are rate-limited (about 60 requests per hour), so a large selection may need to wait before trying again. Binary files and files over 500 KB are not offered in the regular file list. Very large repositories may have an incomplete file tree if GitHub truncates the response.
