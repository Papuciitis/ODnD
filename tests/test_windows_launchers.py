"""Exercise the Windows entry points without building or starting the tabletop."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
import venv


REPO_ROOT = Path(__file__).resolve().parents[1]


@unittest.skipUnless(os.name == 'nt', 'Windows CMD launchers')
class WindowsLauncherTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix='odnd launchers ')
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.checkout = self.root / 'renamed clone'
        self.checkout.mkdir()
        self.env = os.environ.copy()
        self.env.pop('ODND_TABLETOP_PROJECT', None)
        self.env.pop('VARA_TABLETOP_PROJECT', None)
        self.env['USERPROFILE'] = str(self.root / 'user')

    def launcher(self, name):
        copied = self.checkout / name
        shutil.copyfile(REPO_ROOT / name, copied)
        return copied

    def run_launcher(self, launcher, *arguments):
        # /s strips the outer pair of quotes, preserving spaces in the file path.
        command = f'"{self.env["COMSPEC"]}" /d /s /c ""{launcher}" {subprocess.list2cmdline(arguments)}"'
        return subprocess.run(command, env=self.env, cwd=self.root, input='\n',
                              capture_output=True, text=True, encoding='utf-8', timeout=20)

    def tabletop_script(self, project):
        script = project / 'scripts' / 'open-tabletop.ps1'
        script.parent.mkdir(parents=True, exist_ok=True)
        script.write_text("throw 'The locate command must not run this script.'\n", encoding='utf-8')
        return script

    def assert_locates(self, script):
        result = self.run_launcher(self.launcher('Open-ODnD-Tabletop.cmd'), '--locate')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertEqual(result.stdout.strip(), f'"{script}"')

    def test_locate_finds_the_prototype_inside_a_renamed_clone_without_running_it(self):
        script = self.tabletop_script(self.checkout / '.task-tools' / 'tabletop-prototype')
        self.assert_locates(script)

    def test_odnd_project_override_takes_priority_over_the_legacy_override(self):
        preferred = self.root / 'preferred prototype'
        legacy = self.root / 'legacy prototype'
        self.env['ODND_TABLETOP_PROJECT'] = str(preferred)
        self.env['VARA_TABLETOP_PROJECT'] = str(legacy)
        script = self.tabletop_script(preferred)
        self.tabletop_script(legacy)
        self.assert_locates(script)

    def test_legacy_project_override_still_finds_an_existing_installation(self):
        project = self.root / 'legacy prototype'
        self.env['VARA_TABLETOP_PROJECT'] = str(project)
        self.assert_locates(self.tabletop_script(project))

    def test_script_in_the_prototype_checkout_takes_priority_over_overrides(self):
        project = self.root / 'preferred prototype'
        self.env['ODND_TABLETOP_PROJECT'] = str(project)
        self.tabletop_script(project)
        self.assert_locates(self.tabletop_script(self.checkout))

    def test_missing_tabletop_locate_exits_with_an_actionable_odnd_project_hint(self):
        result = self.run_launcher(self.launcher('Open-ODnD-Tabletop.cmd'), '--locate')
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn('ODnD', result.stdout)
        self.assertIn('ODND_TABLETOP_PROJECT', result.stdout)

    def test_existing_documents_installation_is_still_found(self):
        project = Path(self.env['USERPROFILE']) / 'Documents' / 'Vara-DnD' / '.task-tools' / 'tabletop-prototype'
        self.assert_locates(self.tabletop_script(project))

    def test_tabletop_forwards_arguments_and_preserves_a_failed_script_exit_code(self):
        script = self.tabletop_script(self.checkout)
        script.write_text("param([string]$Label, [switch]$NoBrowser)\n"
                          "Write-Output ($Label + ':' + $NoBrowser.IsPresent)\nexit 7\n", encoding='utf-8')
        result = self.run_launcher(self.launcher('Open-ODnD-Tabletop.cmd'), '-Label', 'two words', '-NoBrowser')
        self.assertEqual(result.returncode, 7, result.stdout + result.stderr)
        self.assertIn('two words:True', result.stdout)
        self.assertIn('could not start', result.stdout)

    def test_dnd_forwards_arguments_and_keeps_its_success_and_failure_contract(self):
        script = self.checkout / 'scripts' / 'open-local.ps1'
        script.parent.mkdir()
        script.write_text("param([string]$Label, [int]$ExitCode)\n"
                          "Write-Output $Label\nexit $ExitCode\n", encoding='utf-8')
        launcher = self.launcher('Open-ODnD.cmd')
        for script_exit, expected in [(0, 0), (7, 1)]:
            with self.subTest(script_exit=script_exit):
                result = self.run_launcher(launcher, '-Label', 'two words', '-ExitCode', str(script_exit))
                self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
                self.assertIn('two words', result.stdout)

    def test_local_launcher_runs_packaged_builder_from_another_working_directory(self):
        script = self.checkout / 'scripts' / 'open-local.ps1'
        script.parent.mkdir()
        shutil.copyfile(REPO_ROOT / 'scripts' / 'open-local.ps1', script)
        (self.checkout / 'requirements.txt').write_text('', encoding='utf-8')
        venv.EnvBuilder(with_pip=False).create(self.checkout / '.venv')
        package = self.checkout / 'odnd'
        package.mkdir()
        (package / '__init__.py').write_text('', encoding='utf-8')
        (package / 'build.py').write_text(
            "from pathlib import Path\n"
            "print('Packaged build ran')\n"
            "Path('site').mkdir()\n"
            "Path('site/character.html').write_text('Built', encoding='utf-8')\n",
            encoding='utf-8')
        result = self.run_launcher(self.launcher('Open-ODnD.cmd'), '-NoBrowser')
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn('Packaged build ran', result.stdout)
        self.assertEqual((self.checkout / 'site/character.html').read_text(encoding='utf-8'), 'Built')


if __name__ == '__main__':
    unittest.main()
