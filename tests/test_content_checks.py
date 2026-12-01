import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location('content_checks',Path(__file__).resolve().parents[1]/'scripts/check-content.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)


class OptionalEffectIconTests(unittest.TestCase):
 def test_new_class_based_effects_can_wait_for_artwork(self):
  for name in ['angels-enlightened','attack-up','future-effect']:
   effect={'class':name,'icon':f'/images/mlg-assets/Effect-Icons/{name}.svg'}
   self.assertFalse(module.missing_effect_icon(effect,lambda _:False))
  self.assertFalse(module.missing_effect_icon({'class':'empty','icon':''},lambda _:False))

 def test_explicit_custom_paths_still_require_existing_files(self):
  effect={'class':'new-effect','icon':'/images/custom-effect.svg'}
  self.assertTrue(module.missing_effect_icon(effect,lambda _:False))
  self.assertFalse(module.missing_effect_icon(effect,lambda _:True))
  self.assertTrue(module.missing_effect_icon({'class':'../wrong','icon':'/images/mlg-assets/Effect-Icons/../wrong.svg'},lambda _:False))


if __name__=='__main__':unittest.main()
