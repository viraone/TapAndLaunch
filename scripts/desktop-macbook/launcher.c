#include <dirent.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/wait.h>
#include <spawn.h>

extern char **environ;

int main(void) {
    const char *home = getenv("HOME");
    if (!home || !*home) return 1;

    char path[4096];
    int n = snprintf(path, sizeof(path),
        "%s/Library/Application Support/RickshawDesktop/desktop_worker.py",
        home);
    if (n < 0 || (size_t)n >= sizeof(path)) return 1;

    /* Touch the Desktop as this app, so macOS asks for permission by its name. */
    char desktop[4096];
    int m = snprintf(desktop, sizeof(desktop), "%s/Desktop", home);
    if (m < 0 || (size_t)m >= sizeof(desktop)) return 1;
    DIR *dir = opendir(desktop);
    if (dir) closedir(dir);
    else fprintf(stderr, "Desktop access is not allowed yet.\n");

    char *args[] = {"/usr/bin/python3", "-I", path, NULL};
    pid_t pid;
    if (posix_spawn(&pid, "/usr/bin/python3", NULL, NULL, args, environ) != 0)
        return 1;

    int status;
    if (waitpid(pid, &status, 0) < 0)
        return 1;
    if (!WIFEXITED(status))
        return 1;
    return WEXITSTATUS(status);
}
