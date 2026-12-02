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

class SharedSkillTests(unittest.TestCase):
 def test_shared_skills_resolve_the_referenced_character_case_insensitively(self):
  roster={'c1':{},'c20':{},'c20b':{'base_character':'c20','skill_file':'/alter.json'}}
  definitions={'c1':{'B1':{}},'c20':{'U1':{}},'c20b':{'S1b':{}}}
  self.assertTrue(module.has_skill_reference(roster,definitions,'c1','C20.U1'))
  self.assertTrue(module.has_skill_reference(roster,definitions,'c1','C20B.S1B'))
  self.assertTrue(module.has_skill_reference(roster,definitions,'c20b','U1'))
  for key in ['C20.missing','C99.U1','missing']:
   self.assertFalse(module.has_skill_reference(roster,definitions,'c1',key))
 def test_cycles_do_not_recurse_forever(self):
  self.assertEqual(module.available_skills({'c1':{'base_character':'c2'},'c2':{'base_character':'c1'}},{},'c1'),set())


if __name__=='__main__':unittest.main()
