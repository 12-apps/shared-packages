# The network screen's journeys, portable to any host that mounts
# `createWebTenantNetwork` with its `units`.
#
# Every assertion reads a test id THIS package renders, or a name the run
# itself typed. Which places exist, and who signs in, come from the host's
# world (`defineTenantNetworkWorld`).
Feature: The network of places

  Background:
    Given I am signed in as somebody who manages the whole network
    And I open the network screen

  Scenario: A new group lands in the tree and stays there
    When I create a new group
    Then the new group is in the tree once
    When I reload the network screen
    Then the new group is in the tree once

  Scenario: A new unit lands in the tree and stays there
    When I add a new unit
    Then the new unit is in the tree once
    When I reload the network screen
    Then the new unit is in the tree once

  Scenario: A unit whose address is taken is refused
    Given I add a new unit
    When I try to add another unit with the same name
    Then its address is refused and nothing is saved
    When I reload the network screen
    Then the new unit is in the tree once

  Scenario: A unit moved to another group stays there
    When I move a unit to another group
    Then the unit sits inside that group
    When I reload the network screen
    Then the unit sits inside that group

  Scenario: Deleting a group of empty groups is asked first, and can be cancelled
    When I ask to delete the group that holds only empty groups
    Then I am asked to confirm it as an action that cannot be undone
    When I cancel the deletion
    And I reload the network screen
    Then that group and the groups inside it are still there

  Scenario: Confirming the deletion removes the group and the empty groups inside
    When I ask to delete the group that holds only empty groups
    And I confirm the deletion
    Then that group and the groups inside it are gone
    When I reload the network screen
    Then that group and the groups inside it are gone

  Scenario: A group holding a unit cannot be deleted
    When I open the group that holds a unit
    Then no deletion is offered
